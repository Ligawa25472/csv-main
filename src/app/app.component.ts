import { AfterViewInit, Component, Inject, OnDestroy, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { RouterOutlet } from '@angular/router';
import { HeaderComponent } from './components/header/header.component';
import { FooterComponent } from './components/footer/footer.component';
import { FloatingQrComponent } from './components/floating-qr/floating-qr.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, HeaderComponent, FooterComponent, FloatingQrComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements AfterViewInit, OnDestroy {
  title = 'Mnaaccounting';
  private observer?: IntersectionObserver;
  private sub?: { unsubscribe(): void };
  constructor(@Inject(PLATFORM_ID) private platformId: object, private router: Router) {}
  ngAfterViewInit() {
    if (!isPlatformBrowser(this.platformId) || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.documentElement.classList.add('js-reveal');
    this.observer = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('revealed'); this.observer?.unobserve(e.target); }
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    const scan = () => document.querySelectorAll('section,.service-card,.benefit-card,.visual-banner').forEach(el => { if (!el.classList.contains('revealed')) this.observer?.observe(el); });
    scan();
    this.sub = this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => setTimeout(scan, 60));
  }
  ngOnDestroy() { this.observer?.disconnect(); this.sub?.unsubscribe(); }
}
