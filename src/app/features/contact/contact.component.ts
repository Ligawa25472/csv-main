import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../../components/icon/icon.component';
import { SITE } from '../../core/site.config';

type ContactField = 'name' | 'email' | 'phone' | 'message';

interface ContactApiResponse {
  success?: boolean;
  message?: string;
  error?: string;
  emailSent?: boolean;
  customerEmailSent?: boolean;
}

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  templateUrl: './contact.component.html',
  styleUrl: './contact.component.css',
})
export class ContactComponent {
  site = SITE;

  contactForm: Record<ContactField, string> = {
    name: '',
    email: '',
    phone: '',
    message: '',
  };

  isSubmitting = false;
  isSubmitted = false;
  isError = false;
  successMessage = '';
  errorMessage = '';

  /** Set on the first submit attempt so every invalid field shows its error. */
  submitAttempted = false;
  touched: Record<ContactField, boolean> = {
    name: false,
    email: false,
    phone: false,
    message: false,
  };

  private readonly fields: ContactField[] = ['name', 'email', 'phone', 'message'];

  fieldError(field: ContactField): string | null {
    const value = this.contactForm[field].trim();
    switch (field) {
      case 'name':
        return value ? null : 'Please enter your name.';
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
      case 'message':
        return value ? null : 'Please tell us how we can help you.';
    }
  }

  showError(field: ContactField): boolean {
    return (this.touched[field] || this.submitAttempted) && !!this.fieldError(field);
  }

  markTouched(field: ContactField): void {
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
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: this.contactForm.name.trim(),
          email: this.contactForm.email.trim(),
          phone: this.contactForm.phone.trim(),
          message: this.contactForm.message.trim(),
        }),
      });

      const data = (await response.json().catch(() => null)) as ContactApiResponse | null;

      if (!response.ok || !data?.success) {
        throw new Error(
          data?.error ||
            `Sorry, we could not send your message (error ${response.status}). ` +
              `Please try again or call us directly at ${SITE.phone}.`,
        );
      }

      // Show the server's own wording: it only mentions a confirmation
      // email when one was actually sent.
      this.successMessage =
        data.message ||
        'Your request has been received. We will get back to you within 24 hours.';
      this.isSubmitted = true;
      this.resetForm();
    } catch (error) {
      this.isError = true;
      this.errorMessage =
        error instanceof Error && error.message
          ? error.message
          : `Sorry, we could not send your message. Please try again or call us directly at ${SITE.phone}.`;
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
    this.contactForm = { name: '', email: '', phone: '', message: '' };
    this.touched = { name: false, email: false, phone: false, message: false };
    this.submitAttempted = false;
  }

  contactMethods = [
    {
      icon: 'phone',
      label: 'Call Us',
      value: SITE.phone,
      action: SITE.phoneHref,
      description: 'Speak directly with our team',
    },
    {
      icon: 'mail',
      label: 'Email Us',
      value: SITE.email,
      action: `mailto:${SITE.email}`,
      description: 'Send us a message anytime',
    },
    {
      icon: 'mapPin',
      label: 'Location',
      value: `${SITE.address.locality}, UK`,
      action: '',
      description: 'Serving West Midlands, London & Remote',
    },
  ];

  socialLinks = [
    {
      name: 'LinkedIn',
      handle: 'MNA Accounting LTD',
      url: SITE.social.linkedin,
      imageUrl: '/images/social-linkedin.jpg',
    },
    {
      name: 'Instagram',
      handle: '@MNA accounting LTD',
      url: SITE.social.instagram,
      imageUrl: '/images/social-instagram.png',
    },
    {
      name: 'Facebook',
      handle: 'MNA Accounting LTD',
      url: SITE.social.facebook,
      imageUrl: '/images/social-facebook.jpg',
    },
    {
      name: 'WhatsApp',
      handle: SITE.phone,
      url: SITE.social.whatsapp,
      // whatsapp-logo.png has a baked-in checkerboard background; this is
      // the clean familiar WhatsApp logo.
      imageUrl: '/images/social-whatsapp.png',
    },
  ];
}
