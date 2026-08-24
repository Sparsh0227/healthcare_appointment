import nodemailer from 'nodemailer';
import { ENV } from '../config/env';
import { prisma } from '../prisma';

export interface EmailOptions {
  to: string;
  recipientRole?: 'PATIENT' | 'DOCTOR' | 'ADMIN';
  type: 'BOOKING_CONFIRMATION' | 'APPOINTMENT_REMINDER' | 'CANCELLATION' | 'DOCTOR_LEAVE_ALERT' | 'MEDICATION_REMINDER' | 'POST_VISIT_SUMMARY';
  subject: string;
  html: string;
  metadata?: Record<string, any>;
  icsAttachment?: {
    filename: string;
    content: string;
  };
}

export class EmailService {
  private static transporter: nodemailer.Transporter | null = null;

  private static async getTransporter(): Promise<nodemailer.Transporter> {
    if (!this.transporter) {
      if (process.env.NODE_ENV === 'test') {
        this.transporter = nodemailer.createTransport({
          jsonTransport: true,
        });
      } else if (ENV.SMTP_USER && ENV.SMTP_PASS) {
        this.transporter = nodemailer.createTransport({
          host: ENV.SMTP_HOST,
          port: ENV.SMTP_PORT,
          secure: ENV.SMTP_SECURE,
          auth: {
            user: ENV.SMTP_USER,
            pass: ENV.SMTP_PASS,
          },
        });
      } else {
        // Fallback in-memory stream transport for instant dev testing without network blocking
        this.transporter = nodemailer.createTransport({
          jsonTransport: true,
        });
        console.log('📧 Configured In-Memory Fast JSON Transporter');
      }
    }
    return this.transporter;
  }

  /**
   * Send an email and record in database NotificationLog
   */
  public static async sendEmail(options: EmailOptions): Promise<{ success: boolean; logId: string; previewUrl?: string }> {
    let logRecord;
    try {
      logRecord = await prisma.notificationLog.create({
        data: {
          recipientEmail: options.to,
          recipientRole: options.recipientRole || 'PATIENT',
          type: options.type,
          subject: options.subject,
          body: options.html,
          metadata: options.metadata ? JSON.stringify(options.metadata) : null,
          status: 'PENDING',
        },
      });
    } catch (dbErr) {
      console.error('Failed to create notification log in DB:', dbErr);
    }

    try {
      const transporter = await this.getTransporter();
      const mailOptions: nodemailer.SendMailOptions = {
        from: ENV.EMAIL_FROM,
        to: options.to,
        subject: options.subject,
        html: options.html,
        attachments: options.icsAttachment
          ? [
              {
                filename: options.icsAttachment.filename,
                content: options.icsAttachment.content,
                contentType: 'text/calendar; charset=utf-8; method=REQUEST',
              },
            ]
          : undefined,
      };

      const info = await transporter.sendMail(mailOptions);
      const previewUrl = nodemailer.getTestMessageUrl(info) || undefined;
      if (previewUrl) {
        console.log(`📬 Email Preview URL: ${previewUrl}`);
      }

      if (logRecord) {
        await prisma.notificationLog.update({
          where: { id: logRecord.id },
          data: {
            status: 'SENT',
            sentAt: new Date(),
          },
        });
      }

      return {
        success: true,
        logId: logRecord?.id || 'unlogged',
        previewUrl,
      };
    } catch (err: any) {
      console.error(`❌ Email dispatch to ${options.to} failed:`, err.message);
      if (logRecord) {
        await prisma.notificationLog.update({
          where: { id: logRecord.id },
          data: {
            status: 'FAILED',
            errorDetails: err.message,
            retryCount: { increment: 1 },
          },
        });
      }
      return {
        success: false,
        logId: logRecord?.id || 'unlogged',
      };
    }
  }

  // --- Rich Email HTML Templates ---

  public static getBookingConfirmationTemplate(params: {
    patientName: string;
    doctorName: string;
    specialization: string;
    startTime: string;
    endTime: string;
    googleCalendarUrl?: string;
    urgencyLevel?: string;
  }): string {
    return `
      <!DOCTYPE html>
      <html>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; background-color: #f8fafc; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);">
          <div style="background: linear-gradient(135deg, #0d9488, #0f766e); padding: 28px; text-align: center; color: white;">
            <h1 style="margin: 0; font-size: 24px;">CareSync Medical</h1>
            <p style="margin: 6px 0 0 0; opacity: 0.9; font-size: 15px;">Appointment Confirmation</p>
          </div>
          <div style="padding: 28px;">
            <p style="font-size: 16px;">Hello <strong>${params.patientName}</strong>,</p>
            <p>Your healthcare appointment has been successfully scheduled and confirmed.</p>
            
            <div style="background: #f1f5f9; border-radius: 8px; padding: 20px; margin: 20px 0;">
              <table style="width: 100%; border-collapse: collapse;">
                <tr><td style="padding: 6px 0; color: #64748b;">Doctor:</td><td style="padding: 6px 0; font-weight: bold; color: #0f172a;">Dr. ${params.doctorName} (${params.specialization})</td></tr>
                <tr><td style="padding: 6px 0; color: #64748b;">Date & Time:</td><td style="padding: 6px 0; font-weight: bold; color: #0f172a;">${params.startTime} - ${params.endTime}</td></tr>
                ${params.urgencyLevel ? `<tr><td style="padding: 6px 0; color: #64748b;">AI Intake Triage:</td><td style="padding: 6px 0;"><span style="background: ${params.urgencyLevel === 'High' ? '#fee2e2; color: #991b1b;' : params.urgencyLevel === 'Medium' ? '#fef3c7; color: #92400e;' : '#dcfce7; color: #166534;'} padding: 4px 10px; border-radius: 9999px; font-size: 13px; font-weight: bold;">${params.urgencyLevel} Urgency</span></td></tr>` : ''}
              </table>
            </div>

            ${params.googleCalendarUrl ? `
              <div style="text-align: center; margin: 24px 0;">
                <a href="${params.googleCalendarUrl}" target="_blank" style="display: inline-block; background: #0d9488; color: #ffffff; padding: 12px 24px; border-radius: 8px; font-weight: bold; text-decoration: none;">Add to Google Calendar</a>
              </div>
            ` : ''}

            <p style="color: #64748b; font-size: 14px; margin-top: 24px;">Please arrive 10 minutes prior to your scheduled time. An iCalendar (.ics) invite is also attached to this email.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  public static getDoctorLeaveAlertTemplate(params: {
    patientName: string;
    doctorName: string;
    originalDate: string;
    rescheduleUrl: string;
    reason?: string;
  }): string {
    return `
      <!DOCTYPE html>
      <html>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; background-color: #f8fafc; padding: 20px;">
        <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0;">
          <div style="background: #e11d48; padding: 24px; text-align: center; color: white;">
            <h1 style="margin: 0; font-size: 22px;">Important Schedule Update</h1>
            <p style="margin: 6px 0 0 0; opacity: 0.9;">Doctor Unavailability Notice</p>
          </div>
          <div style="padding: 28px;">
            <p>Dear <strong>${params.patientName}</strong>,</p>
            <p>We regret to inform you that <strong>Dr. ${params.doctorName}</strong> is on unexpected leave for your scheduled appointment on <strong>${params.originalDate}</strong>${params.reason ? ` (${params.reason})` : ''}.</p>
            <p>Your appointment has been automatically cancelled to avoid waiting, and no charges have been applied.</p>
            
            <div style="text-align: center; margin: 28px 0;">
              <a href="${params.rescheduleUrl}" target="_blank" style="background: #0d9488; color: white; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: bold;">Click Here to Reschedule Instantly</a>
            </div>

            <p style="color: #64748b; font-size: 14px;">We apologize for the inconvenience and appreciate your understanding.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  public static getMedicationReminderTemplate(params: {
    patientName: string;
    medicineName: string;
    dosage: string;
    instructions?: string;
    doctorName: string;
  }): string {
    return `
      <!DOCTYPE html>
      <html>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; background-color: #f8fafc; padding: 20px;">
        <div style="max-width: 550px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden;">
          <div style="background: #0284c7; padding: 20px; text-align: center; color: white;">
            <h2 style="margin: 0; font-size: 20px;">💊 Medication Reminder</h2>
          </div>
          <div style="padding: 24px;">
            <p>Hello <strong>${params.patientName}</strong>,</p>
            <p>This is a timely reminder to take your prescribed medication:</p>
            
            <div style="background: #e0f2fe; border-left: 4px solid #0284c7; padding: 16px; border-radius: 6px; margin: 16px 0;">
              <h3 style="margin: 0 0 8px 0; color: #0369a1;">${params.medicineName}</h3>
              <p style="margin: 4px 0;"><strong>Dosage:</strong> ${params.dosage}</p>
              ${params.instructions ? `<p style="margin: 4px 0;"><strong>Instructions:</strong> ${params.instructions}</p>` : ''}
              <p style="margin: 4px 0; font-size: 13px; color: #64748b;">Prescribed by Dr. ${params.doctorName}</p>
            </div>
            
            <p style="font-size: 13px; color: #64748b;">Consistency in taking your medications is vital for your recovery.</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }

  public static getPostVisitSummaryTemplate(params: {
    patientName: string;
    doctorName: string;
    diagnosis: string;
    summary: string;
    followUpSteps: string;
    prescriptions: Array<{ name: string; dosage: string; frequency: string; duration: number }>;
  }): string {
    return `
      <!DOCTYPE html>
      <html>
      <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #1e293b; background-color: #f8fafc; padding: 20px;">
        <div style="max-width: 650px; margin: 0 auto; background: #ffffff; border-radius: 12px; border: 1px solid #e2e8f0; overflow: hidden;">
          <div style="background: #0d9488; padding: 24px; text-align: center; color: white;">
            <h1 style="margin: 0; font-size: 22px;">Your Post-Visit Care Summary</h1>
            <p style="margin: 4px 0 0 0; opacity: 0.9;">Dr. ${params.doctorName}</p>
          </div>
          <div style="padding: 28px;">
            <p>Dear <strong>${params.patientName}</strong>,</p>
            <p>Here is the patient-friendly summary of your consultation.</p>

            ${params.diagnosis ? `
              <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
                <h4 style="margin: 0 0 6px 0; color: #0d9488;">Diagnosis:</h4>
                <p style="margin: 0; font-weight: 500;">${params.diagnosis}</p>
              </div>
            ` : ''}

            <h4 style="color: #0f172a; margin-top: 20px;">Doctor's Summary for You:</h4>
            <div style="background: #f0fdfa; border-left: 4px solid #0d9488; padding: 16px; border-radius: 6px; font-size: 15px;">
              ${params.summary.replace(/\n/g, '<br/>')}
            </div>

            ${params.prescriptions.length > 0 ? `
              <h4 style="color: #0f172a; margin-top: 24px;">Prescribed Medications:</h4>
              <table style="width: 100%; border-collapse: collapse; margin-top: 8px; border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden;">
                <thead>
                  <tr style="background: #f1f5f9; text-align: left; font-size: 13px;">
                    <th style="padding: 10px;">Medicine</th>
                    <th style="padding: 10px;">Dosage</th>
                    <th style="padding: 10px;">Frequency</th>
                    <th style="padding: 10px;">Duration</th>
                  </tr>
                </thead>
                <tbody>
                  ${params.prescriptions.map(p => `
                    <tr style="border-top: 1px solid #e2e8f0; font-size: 14px;">
                      <td style="padding: 10px; font-weight: bold;">${p.name}</td>
                      <td style="padding: 10px;">${p.dosage}</td>
                      <td style="padding: 10px;">${p.frequency.replace('_', ' ')}</td>
                      <td style="padding: 10px;">${p.duration} days</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : ''}

            <h4 style="color: #0f172a; margin-top: 24px;">Follow-up & Recovery Steps:</h4>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; font-size: 14px; line-height: 1.7;">
              ${params.followUpSteps.replace(/\n/g, '<br/>')}
            </div>

            <p style="margin-top: 24px; color: #64748b; font-size: 13px; text-align: center;">Wishing you a speedy recovery! CareSync Health Team</p>
          </div>
        </div>
      </body>
      </html>
    `;
  }
}
