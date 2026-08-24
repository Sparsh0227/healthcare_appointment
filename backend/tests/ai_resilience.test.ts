import { AIService } from '../src/services/ai.service';

describe('AI / LLM Integration & Graceful Failure Resilience', () => {
  it('should analyze high urgency symptoms accurately (chest pain / breathing distress)', async () => {
    const result = await AIService.analyzeSymptoms(
      'Experiencing severe crushing chest pain radiating to left jaw with shortness of breath.'
    );

    expect(result).toBeDefined();
    expect(result.urgency).toBe('High');
    expect(result.chiefComplaint).toBeDefined();
    expect(result.suggestedQuestions.length).toBeGreaterThanOrEqual(3);
  });

  it('should analyze medium urgency symptoms accurately (fever / rash / persistent cough)', async () => {
    const result = await AIService.analyzeSymptoms(
      'High fever of 102F and persistent wet cough for 3 days with ear pain.'
    );

    expect(result).toBeDefined();
    expect(result.urgency).toBe('Medium');
    expect(result.suggestedQuestions.length).toBeGreaterThanOrEqual(3);
  });

  it('should analyze low urgency symptoms accurately (routine checkup / mild headache)', async () => {
    const result = await AIService.analyzeSymptoms(
      'Routine annual physical examination and general health wellness check.'
    );

    expect(result).toBeDefined();
    expect(result.urgency).toBe('Low');
    expect(result.suggestedQuestions.length).toBeGreaterThanOrEqual(3);
  });

  it('should generate patient-friendly post-visit summaries gracefully even with offline fallback', async () => {
    const clinicalNotes = 'Patient diagnosed with acute pharyngitis. Prescribed Amoxicillin 500mg TID. Advised warm saline gargles.';
    const rxDetails = 'Amoxicillin 500mg, Thrice Daily, for 7 days';

    const result = await AIService.generatePostVisitSummary(clinicalNotes, rxDetails);

    expect(result).toBeDefined();
    expect(result.patientFriendlySummary).toBeDefined();
    expect(result.followUpSteps).toBeDefined();
    expect(result.patientFriendlySummary.length).toBeGreaterThan(20);
  });
});
