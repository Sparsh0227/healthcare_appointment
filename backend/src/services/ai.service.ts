import { GoogleGenerativeAI } from '@google/generative-ai';
import { ENV } from '../config/env';

export interface PreVisitAnalysisResult {
  urgency: 'Low' | 'Medium' | 'High';
  chiefComplaint: string;
  suggestedQuestions: string[];
  rawResponse: string;
  isFallback?: boolean;
}

export interface PostVisitSummaryResult {
  patientFriendlySummary: string;
  followUpSteps: string;
  rawResponse: string;
  isFallback?: boolean;
}

export class AIService {
  private static geminiClient: GoogleGenerativeAI | null = null;

  private static getGeminiClient(): GoogleGenerativeAI | null {
    if (!this.geminiClient && ENV.GEMINI_API_KEY) {
      this.geminiClient = new GoogleGenerativeAI(ENV.GEMINI_API_KEY);
    }
    return this.geminiClient;
  }

  /**
   * Pre-visit symptom analysis
   * Guideline prompt: "Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Symptoms: <symptoms>"
   */
  public static async analyzeSymptoms(symptoms: string): Promise<PreVisitAnalysisResult> {
    if (!symptoms || symptoms.trim().length === 0) {
      return {
        urgency: 'Low',
        chiefComplaint: 'General Consultation / Unspecified symptoms',
        suggestedQuestions: [
          'What are your primary symptoms and how long have they been present?',
          'Are you currently taking any prescription or over-the-counter medications?',
          'Have you experienced these symptoms before or has anything made them better or worse?'
        ],
        rawResponse: 'Default intake summary for general consultation.',
        isFallback: true,
      };
    }

    // Try Gemini LLM if API Key is configured
    try {
      const client = this.getGeminiClient();
      if (client) {
        const model = client.getGenerativeModel({ model: 'gemini-1.5-flash' });
        const systemPrompt = `You are a clinical triage AI assistant. Given patient symptoms, evaluate them and respond strictly with JSON formatted as follows:
{
  "urgency": "Low" | "Medium" | "High",
  "chiefComplaint": "A concise 3-10 word clinical chief complaint",
  "suggestedQuestions": [
    "Question 1 for doctor to ask",
    "Question 2 for doctor to ask",
    "Question 3 for doctor to ask"
  ]
}
Guideline prompt: Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Symptoms: ${symptoms}`;

        const result = await model.generateContent(systemPrompt);
        const text = result.response.text();
        
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          const urgency = ['Low', 'Medium', 'High'].includes(parsed.urgency) ? parsed.urgency : 'Medium';
          return {
            urgency,
            chiefComplaint: parsed.chiefComplaint || symptoms.slice(0, 80),
            suggestedQuestions: Array.isArray(parsed.suggestedQuestions) && parsed.suggestedQuestions.length >= 3
              ? parsed.suggestedQuestions.slice(0, 3)
              : this.generateRuleBasedQuestions(symptoms),
            rawResponse: text,
            isFallback: false,
          };
        }
      }
    } catch (error) {
      console.warn('⚠️ LLM Pre-Visit Analysis failed (falling back to graceful clinical heuristic engine):', (error as Error).message);
    }

    // Graceful Fallback Heuristic Rule Engine
    return this.fallbackSymptomAnalysis(symptoms);
  }

  /**
   * Post-visit clinical notes summary for patient
   * Guideline prompt: "Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps: <notes>"
   */
  public static async generatePostVisitSummary(clinicalNotes: string, prescriptionDetails?: string): Promise<PostVisitSummaryResult> {
    const combinedNotes = `${clinicalNotes || 'General consultation completed.'}${prescriptionDetails ? `\nPrescribed Medications:\n${prescriptionDetails}` : ''}`;

    try {
      const client = this.getGeminiClient();
      if (client) {
        const model = client.getGenerativeModel({ model: 'gemini-1.5-flash' });
        const prompt = `You are a compassionate medical communicator. Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps. Use simple, jargon-free language.
Respond in JSON format:
{
  "patientFriendlySummary": "Clear, reassuring plain-language explanation of diagnosis and visit findings",
  "followUpSteps": "Bullet points for resting, diet, when to seek emergency care, and when to book the next appointment"
}
Notes to convert:
${combinedNotes}`;

        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          return {
            patientFriendlySummary: parsed.patientFriendlySummary || 'Thank you for your visit. Please review your doctor\'s instructions.',
            followUpSteps: parsed.followUpSteps || 'Take prescribed medications on time, stay hydrated, and contact the clinic if symptoms worsen.',
            rawResponse: text,
            isFallback: false,
          };
        }
      }
    } catch (error) {
      console.warn('⚠️ LLM Post-Visit Summary failed (falling back to graceful clinical heuristic engine):', (error as Error).message);
    }

    // Graceful Fallback Rule Engine
    return this.fallbackPostVisitSummary(clinicalNotes, prescriptionDetails);
  }

  // --- Clinical Heuristic Fallback Engines ---

  private static fallbackSymptomAnalysis(symptoms: string): PreVisitAnalysisResult {
    const lower = symptoms.toLowerCase();

    // High urgency triggers
    const highUrgencyKeywords = [
      'chest pain', 'heart attack', 'shortness of breath', 'can\'t breathe', 'difficulty breathing',
      'severe bleeding', 'loss of consciousness', 'stroke', 'paralysis', 'slurred speech',
      'sudden numbness', 'severe head injury', 'anaphylaxis', 'choking', 'suicidal'
    ];

    // Medium urgency triggers
    const mediumUrgencyKeywords = [
      'fever', 'persistent cough', 'vomiting', 'diarrhea', 'severe pain', 'fracture', 'sprain',
      'dizziness', 'infection', 'ear pain', 'migraine', 'abdominal pain', 'burn', 'swelling',
      'rash spreading', 'blood in urine', 'blood in stool', 'palpitation'
    ];

    let urgency: 'Low' | 'Medium' | 'High' = 'Low';
    if (highUrgencyKeywords.some(kw => lower.includes(kw))) {
      urgency = 'High';
    } else if (mediumUrgencyKeywords.some(kw => lower.includes(kw))) {
      urgency = 'Medium';
    }

    // Generate chief complaint
    const words = symptoms.trim().split(/\s+/);
    const chiefComplaint = words.length > 8 ? words.slice(0, 8).join(' ') + '...' : symptoms.trim();

    return {
      urgency,
      chiefComplaint,
      suggestedQuestions: this.generateRuleBasedQuestions(symptoms),
      rawResponse: `[Rule-Based Heuristic Analysis] Urgency: ${urgency}, Chief Complaint: ${chiefComplaint}`,
      isFallback: true,
    };
  }

  private static generateRuleBasedQuestions(symptoms: string): string[] {
    const lower = symptoms.toLowerCase();
    const questions: string[] = [];

    if (lower.includes('pain') || lower.includes('ache') || lower.includes('hurt')) {
      questions.push('On a scale of 1 to 10, how would you rate the pain, and does it radiate anywhere else?');
    } else {
      questions.push('When did you first notice these symptoms, and have they been getting progressively worse?');
    }

    if (lower.includes('fever') || lower.includes('chills') || lower.includes('temperature')) {
      questions.push('Have you measured your highest temperature, and have you taken any antipyretics like paracetamol?');
    } else if (lower.includes('cough') || lower.includes('throat') || lower.includes('cold')) {
      questions.push('Is the cough dry or productive, and are you experiencing any difficulty swallowing or breathing?');
    } else if (lower.includes('stomach') || lower.includes('belly') || lower.includes('nausea') || lower.includes('vomit')) {
      questions.push('Are you able to keep fluids down, and have there been any changes in your bowel movements?');
    } else {
      questions.push('Are there specific times of day or activities that trigger or relieve your symptoms?');
    }

    questions.push('Do you have any known allergies, chronic conditions, or medications you take regularly?');
    return questions;
  }

  private static fallbackPostVisitSummary(clinicalNotes: string, prescriptionDetails?: string): PostVisitSummaryResult {
    const cleanNotes = clinicalNotes?.trim() || 'Routine examination completed.';
    const summary = `During your consultation, the doctor evaluated your condition: "${cleanNotes}". Please ensure you follow the advised treatment plan closely and allow sufficient time for recovery.`;
    
    let followUp = `• Adhere strictly to the medication timings listed below.\n• Drink plenty of water and get adequate rest.\n• Monitor your symptoms daily.\n• Return for a follow-up visit if symptoms persist or seek urgent medical attention if you experience severe discomfort.`;
    if (prescriptionDetails) {
      followUp = `• Follow your prescription schedule:\n${prescriptionDetails}\n${followUp}`;
    }

    return {
      patientFriendlySummary: summary,
      followUpSteps: followUp,
      rawResponse: `[Rule-Based Post-Visit Synthesis] Summary: ${summary}`,
      isFallback: true,
    };
  }
}
