import {
  Component,
  AfterViewInit,
  ElementRef,
  Inject,
  PLATFORM_ID,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { IconComponent } from '../../components/icon/icon.component';
import { RouterModule } from '@angular/router';
import { isPlatformBrowser } from '@angular/common';
import { SITE } from '../../core/site.config';

@Component({
  selector: 'app-about',
  standalone: true,
  imports: [CommonModule, RouterModule, IconComponent],
  templateUrl: './about.component.html',
  styleUrl: './about.component.css',
})
export class AboutComponent implements AfterViewInit {
  site = SITE;
  values = [
    {
      imageUrl:
        'https://images.unsplash.com/photo-1521791136064-7986c2920216?w=1200&q=80&auto=format&fit=crop',
      title: 'Affordability',
      description: 'Transparent pricing with no hidden fees.',
    },
    {
      imageUrl:
        'https://s7nje1ay02rvfkep.public.blob.vercel-storage.com/istockphoto-1311977471-612x612.jpg',
      title: 'Growth-Focused Advice',
      description: 'We go beyond compliance to help you grow.',
    },
    {
      imageUrl:
        'https://s7nje1ay02rvfkep.public.blob.vercel-storage.com/istockphoto-1338373163-612x612.jpg',
      title: 'Local Expertise',
      description:
        'Deep understanding of the West Midlands business landscape.',
    },
    {
      imageUrl:
        'https://images.unsplash.com/photo-1600880292203-757bb62b4baf?w=1200&q=80&auto=format&fit=crop',
      title: 'Personal Service',
      description: "You'll always deal with someone who knows your business.",
    },
  ];

  clientTypes = [
    {
      icon: 'building',
      title: 'Small to Medium Businesses',
      description: 'Complete accounting solutions for growing companies',
    },
    {
      icon: 'user',
      title: 'Sole Traders',
      description: 'Tailored services for individual business owners',
    },
    {
      icon: 'wrench',
      title: 'Contractors & Freelancers',
      description: 'Specialist support for independent professionals',
    },
    {
      icon: 'target',
      title: 'Startups & Growing Companies',
      description: 'Flexible services that scale with your business',
    },
  ];

  constructor(
    private elementRef: ElementRef,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngAfterViewInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      setTimeout(() => {
        this.initializeTrustbox();
      }, 100);
    }
  }

  private initializeTrustbox(): void {
    // Trustpilot Review Collector only (free plan). The bootstrap script is
    // loaded in src/index.html; on SPA navigation, ask it to render the
    // widget in this component if it is already available.
    const trustpilot = (window as any).Trustpilot;
    if (!trustpilot?.loadFromElement) return;
    this.elementRef.nativeElement
      .querySelectorAll('.trustpilot-widget')
      .forEach((el: Element) => trustpilot.loadFromElement(el));
  }

  scrollToContact() {
    if (typeof document !== 'undefined') {
      const contactSection = document.getElementById('contact');
      if (contactSection) {
        contactSection.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }
}
