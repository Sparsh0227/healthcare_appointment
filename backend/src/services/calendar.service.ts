import { google } from 'googleapis';
import ical, { ICalCalendarMethod } from 'ical-generator';
import { ENV } from '../config/env';

export interface CalendarEventPayload {
  summary: string;
  description: string;
  location?: string;
  startTime: Date;
  endTime: Date;
  patientEmail: string;
  doctorEmail: string;
  doctorName: string;
  patientName: string;
}

export class CalendarService {
  private static oauth2Client: any = null;

  private static getOAuthClient() {
    if (!this.oauth2Client && ENV.GOOGLE_CLIENT_ID && ENV.GOOGLE_CLIENT_SECRET) {
      this.oauth2Client = new google.auth.OAuth2(
        ENV.GOOGLE_CLIENT_ID,
        ENV.GOOGLE_CLIENT_SECRET,
        ENV.GOOGLE_REDIRECT_URI
      );
      if (ENV.GOOGLE_REFRESH_TOKEN) {
        this.oauth2Client.setCredentials({ refresh_token: ENV.GOOGLE_REFRESH_TOKEN });
      }
    }
    return this.oauth2Client;
  }

  /**
   * Create Google Calendar Event via API (or return web link & ICS if credentials not configured)
   */
  public static async createEvent(payload: CalendarEventPayload): Promise<{
    eventId?: string;
    calendarLink: string;
    icsContent: string;
  }> {
    let eventId: string | undefined = undefined;
    let calendarLink = this.generateGoogleCalendarWebLink(payload);
    const icsContent = this.generateIcsContent(payload);

    try {
      const auth = this.getOAuthClient();
      if (auth && ENV.GOOGLE_REFRESH_TOKEN) {
        const calendar = google.calendar({ version: 'v3', auth });
        const res = await calendar.events.insert({
          calendarId: 'primary',
          sendUpdates: 'all',
          requestBody: {
            summary: payload.summary,
            description: payload.description,
            location: payload.location || 'CareSync Medical Clinic',
            start: { dateTime: payload.startTime.toISOString() },
            end: { dateTime: payload.endTime.toISOString() },
            attendees: [
              { email: payload.patientEmail, displayName: payload.patientName },
              { email: payload.doctorEmail, displayName: payload.doctorName },
            ],
            reminders: {
              useDefault: false,
              overrides: [
                { method: 'email', minutes: 24 * 60 },
                { method: 'popup', minutes: 60 },
              ],
            },
          },
        });

        if (res.data.id) {
          eventId = res.data.id;
          if (res.data.htmlLink) {
            calendarLink = res.data.htmlLink;
          }
        }
      }
    } catch (error: any) {
      console.warn('⚠️ Google Calendar API event creation skipped/fallback:', error.message);
    }

    return {
      eventId,
      calendarLink,
      icsContent,
    };
  }

  /**
   * Update Google Calendar Event on Reschedule
   */
  public static async updateEvent(
    eventId: string,
    payload: CalendarEventPayload
  ): Promise<boolean> {
    try {
      const auth = this.getOAuthClient();
      if (auth && ENV.GOOGLE_REFRESH_TOKEN && eventId) {
        const calendar = google.calendar({ version: 'v3', auth });
        await calendar.events.patch({
          calendarId: 'primary',
          eventId: eventId,
          sendUpdates: 'all',
          requestBody: {
            summary: payload.summary,
            description: payload.description,
            start: { dateTime: payload.startTime.toISOString() },
            end: { dateTime: payload.endTime.toISOString() },
          },
        });
        return true;
      }
    } catch (error: any) {
      console.warn('⚠️ Google Calendar API event update failed:', error.message);
    }
    return false;
  }

  /**
   * Delete Google Calendar Event on Cancellation
   */
  public static async deleteEvent(eventId: string): Promise<boolean> {
    try {
      const auth = this.getOAuthClient();
      if (auth && ENV.GOOGLE_REFRESH_TOKEN && eventId) {
        const calendar = google.calendar({ version: 'v3', auth });
        await calendar.events.delete({
          calendarId: 'primary',
          eventId: eventId,
          sendUpdates: 'all',
        });
        return true;
      }
    } catch (error: any) {
      console.warn('⚠️ Google Calendar API event delete failed:', error.message);
    }
    return false;
  }

  /**
   * Generate 1-click Direct Google Calendar Web Link (action=TEMPLATE)
   */
  public static generateGoogleCalendarWebLink(payload: CalendarEventPayload): string {
    const formatGDate = (d: Date) => d.toISOString().replace(/-|:|\.\d\d\d/g, '');
    const startStr = formatGDate(payload.startTime);
    const endStr = formatGDate(payload.endTime);
    
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: payload.summary,
      dates: `${startStr}/${endStr}`,
      details: payload.description,
      location: payload.location || 'CareSync Medical Clinic',
      add: `${payload.patientEmail},${payload.doctorEmail}`,
    });

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  /**
   * Generate RFC 5545 standard .ics file string
   */
  public static generateIcsContent(payload: CalendarEventPayload): string {
    const cal = ical({ name: 'CareSync Healthcare Appointments' });
    cal.method(ICalCalendarMethod.REQUEST);

    cal.createEvent({
      start: payload.startTime,
      end: payload.endTime,
      summary: payload.summary,
      description: payload.description,
      location: payload.location || 'CareSync Medical Clinic',
      organizer: {
        name: 'CareSync Appointments',
        email: 'appointments@caresync.health',
      },
      attendees: [
        { name: payload.patientName, email: payload.patientEmail, rsvp: true },
        { name: payload.doctorName, email: payload.doctorEmail, rsvp: true },
      ],
    });

    return cal.toString();
  }
}
