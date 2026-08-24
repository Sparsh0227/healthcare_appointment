import { Request, Response } from 'express';
import { AIService } from '../services/ai.service';

export class AIController {
  /**
   * Preview pre-visit analysis for symptoms
   */
  public static async previewPreVisit(req: Request, res: Response) {
    try {
      const { symptoms } = req.body;
      if (!symptoms) {
        return res.status(400).json({ error: 'Symptoms string is required.' });
      }

      const result = await AIService.analyzeSymptoms(symptoms);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }

  /**
   * Preview post-visit clinical summary
   */
  public static async previewPostVisit(req: Request, res: Response) {
    try {
      const { clinicalNotes, prescriptionDetails } = req.body;
      const result = await AIService.generatePostVisitSummary(clinicalNotes, prescriptionDetails);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
}
