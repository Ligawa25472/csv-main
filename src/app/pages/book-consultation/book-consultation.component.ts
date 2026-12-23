import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { IconComponent } from '../../components/icon/icon.component';
import { SITE } from '../../core/site.config';

type BookingField =
  | 'name'
  | 'email'
  | 'phone'
  | 'businessType'
  | 'consultationType'
  | 'preferredDate';

interface BookingApiResponse {
  success?: boolean;
  message?: string;
  error?: string;
  emailSent?: boolean;
  customerEmailSent?: boolean;
}

@Component({
  selector: 'app-book-consultation',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, IconComponent],
  templateUrl: './book-consultation.component.html',
  styleUrl: './book-consultation.component.css',
})
export class BookConsultationComponent {
  site = SITE;

  bookingForm = {
    name: '',
    email: '',
    phone: '',
    businessType: '',
    consultationType: '',
    preferredDate: '',
    preferredTime: '',
    format: '',
    message: '',
  };

  isSubmitting = false;
  isSubmitted = false;
  isError = false;
  successMessage = '';
  errorMessage = '';

  /** Set on the first submit attempt so every invalid field shows its error. */
  submitAttempted = false;
  touched: Record<BookingField, boolean> = {
    name: false,
    email: false,
    phone: false,
    businessType: false,
    consultationType: false,
    preferredDate: false,
  };

  private readonly fields: BookingField[] = [
    'name',
    'email',
    'phone',
    'businessType',
    'consultationType',
    'preferredDate',
  ];

  /** Earliest selectable date (today, local time) for the date input. */
  readonly minDate = BookConsultationComponent.todayString();

  private static todayString(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  businessTypes = [
    'Sole Trader',
    'Partnership',
    'Limited Company',
    'Limited Liability Partnership',
    'Non-Profit',
    'Other',
  ];

  consultationTypes = [
    'Tax Planning & Compliance',
    'Bookkeeping & Accounting',
    'Payroll & PAYE',
    'VAT & HMRC Compliance',
    'Business Setup',
    'Other',
  ];

  meetingFormats = [
    'Video Call (Zoom/Teams)',
    'Phone Call',
    'In-Person (Birmingham office)',
  ];

  timeSlots = [
    '09:00 AM',
    '09:30 AM',
    '10:00 AM',
    '10:30 AM',
    '11:00 AM',
    '11:30 AM',
    '02:00 PM',
    '02:30 PM',
    '03:00 PM',
    '03:30 PM',
    '04:00 PM',
    '04:30 PM',
  ];

  fieldError(field: BookingField): string | null {
    const value = this.bookingForm[field].trim();
    switch (field) {
      case 'name':
        return value ? null : 'Please enter your full name.';
      case 'email':
        if (!value) {
          return 'Please enter your email address.';
        }
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
          ? null
          : 'Please enter a valid email address, e.g. you@example.co.uk.';
      case 'phone': {
        if (!value) {
          return 'Please enter your phone number.';
        }
        const digits = value.replace(/\D/g, '');
        return digits.length >= 10 && digits.length <= 15
          ? null
          : 'Please enter a valid phone number (at least 10 digits).';
      }
      case 'businessType':
        return value ? null : 'Please select your business type.';
      case 'consultationType':
        return value ? null : 'Please select a consultation type.';
      case 'preferredDate':
        if (!value) {
          return 'Please choose a preferred date.';
        }
        return value >= BookConsultationComponent.todayString()
          ? null
          : 'Please choose a date that is not in the past.';
    }
  }

  showError(field: BookingField): boolean {
    return (this.touched[field] || this.submitAttempted) && !!this.fieldError(field);
  }

  markTouched(field: BookingField): void {
    this.touched[field] = true;
  }

  isFormValid(): boolean {
    return this.fields.every((field) => !this.fieldError(field));
  }

  async onSubmit(): Promise<void> {
    if (this.isSubmitting) {
      return;
    }
    this.submitAttempted = true;
    this.isSubmitted = false;
    this.isError = false;

    if (!this.isFormValid()) {
      const firstInvalid = this.fields.find((field) => this.fieldError(field));
      if (firstInvalid) {
        document.getElementById(firstInvalid)?.focus();
      }
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';

    try {
      const response = await fetch('/api/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: this.bookingForm.name.trim(),
          email: this.bookingForm.email.trim(),
          phone: this.bookingForm.phone.trim(),
          businessType: this.bookingForm.businessType,
          // The API stores the consultation type as the booking topic and
          // the free-text message as its notes.
          topic: this.bookingForm.consultationType,
          preferredDate: this.bookingForm.preferredDate,
          preferredTime: this.bookingForm.preferredTime,
          format: this.bookingForm.format || 'Not specified',
          notes: this.bookingForm.message.trim(),
        }),
      });

      const data = (await response.json().catch(() => null)) as BookingApiResponse | null;

      if (!response.ok || !data?.success) {
        throw new Error(
          data?.error ||
            `Sorry, we could not submit your booking request (error ${response.status}). ` +
              `Please try again or call us at ${SITE.phone}.`,
        );
      }

      // Show the server's own wording: this is a request received, not a
      // confirmed appointment, and it only mentions a confirmation email
      // when one was actually sent.
      this.successMessage =
        data.message ||
        'Your booking request has been received. We will contact you within 24 hours to confirm your appointment.';
      this.isSubmitted = true;
      this.resetForm();
    } catch (error) {
      console.error('Booking form error:', error);
      this.isError = true;
      this.errorMessage =
        error instanceof Error && error.message
          ? error.message
          : `Sorry, we could not submit your booking request. Please try again or call us at ${SITE.phone}.`;
    } finally {
      this.isSubmitting = false;
    }
  }

  dismissSuccess(): void {
    this.isSubmitted = false;
  }

  dismissError(): void {
    this.isError = false;
  }

  resetForm(): void {
    this.bookingForm = {
      name: '',
      email: '',
      phone: '',
      businessType: '',
      consultationType: '',
      preferredDate: '',
      preferredTime: '',
      format: '',
      message: '',
    };
    this.touched = {
      name: false,
      email: false,
      phone: false,
      businessType: false,
      consultationType: false,
      preferredDate: false,
    };
    this.submitAttempted = false;
  }
}
