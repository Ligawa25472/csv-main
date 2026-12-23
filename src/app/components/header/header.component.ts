import { Component, HostListener, OnDestroy } from '@angular/core';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { filter } from 'rxjs/operators';
import { CommonModule } from '@angular/common';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterModule, CommonModule, IconComponent],
  templateUrl: './header.component.html',
  styleUrls: ['./header.component.css'],
})
export class HeaderComponent implements OnDestroy {
  private routerSub;
  constructor(private router: Router) {
    this.routerSub = this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      if (this.activeDropdown) this.suppressedDropdown = this.activeDropdown;
      this.activeDropdown = null;
      // Never leave mobile menu / body scroll-lock behind after navigation
      if (this.isMenuOpen) this.closeMenu();
      if (typeof document !== 'undefined') document.body.classList.remove('no-scroll');
    });
  }
  isMenuOpen = false;
  activeDropdown: string | null = null;
  // Menu the user explicitly closed while still hovering/focused, so the
  // CSS :hover/:focus-within rules do not immediately reopen it.
  private suppressedDropdown: string | null = null;

  toggleMenu() {
    this.isMenuOpen = !this.isMenuOpen;
    this.syncBodyScroll();
    if (this.isMenuOpen) {
      this.focusSoon('.nav-mobile .close-btn');
    }
  }

  toggleDropdown(menu: string, event: Event) {
    event.preventDefault();
    event.stopPropagation();
    if (this.activeDropdown === menu) {
      this.activeDropdown = null;
      this.suppressedDropdown = menu;
    } else {
      this.activeDropdown = menu;
      this.suppressedDropdown = null;
    }
  }

  isDropdownOpen(menu: string): boolean {
    return this.activeDropdown === menu;
  }

  isDropdownSuppressed(menu: string): boolean {
    return this.suppressedDropdown === menu;
  }

  clearSuppressed(menu: string) {
    if (this.suppressedDropdown === menu) {
      this.suppressedDropdown = null;
    }
  }

  onDropdownFocusOut(menu: string, event: FocusEvent) {
    const container = event.currentTarget as HTMLElement | null;
    const next = event.relatedTarget as Node | null;
    if (container && next && !container.contains(next)) {
      this.clearSuppressed(menu);
      if (this.activeDropdown === menu) {
        this.activeDropdown = null;
      }
    }
  }

  closeDropdown() {
    // Suppress hover/focus reopening until pointer leaves, so the menu
    // does not stay open over the destination page hero.
    if (this.activeDropdown) this.suppressedDropdown = this.activeDropdown;
    this.activeDropdown = null;
  }

  closeMenu(returnFocus = false) {
    this.isMenuOpen = false;
    this.syncBodyScroll();
    if (returnFocus) {
      this.focusSoon('.mobile-menu-btn');
    }
  }

  private focusSoon(selector: string) {
    if (typeof document === 'undefined') return;
    setTimeout(() => {
      const el = document.querySelector<HTMLElement>(selector);
      el?.focus({ preventScroll: true });
    }, 0);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement | null;
    if (target && !target.closest('.dropdown')) {
      this.closeDropdown();
    }
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.activeDropdown) {
      this.suppressedDropdown = this.activeDropdown;
      this.activeDropdown = null;
    }
    if (this.isMenuOpen) {
      this.closeMenu(true);
    }
  }

  @HostListener('window:resize')
  onResize() {
    // Desktop layout hides the mobile menu/overlay, so never leave the
    // body scroll-lock behind when crossing to desktop width.
    if (typeof window !== 'undefined' && window.innerWidth >= 768 && this.isMenuOpen) {
      this.closeMenu();
    }
  }

  private syncBodyScroll() {
    if (typeof document !== 'undefined' && document && document.body) {
      document.body.classList.toggle('no-scroll', this.isMenuOpen);
    }
  }

  ngOnDestroy() {
    this.routerSub?.unsubscribe();
    if (typeof document !== 'undefined' && document && document.body) {
      document.body.classList.remove('no-scroll');
    }
  }
}
