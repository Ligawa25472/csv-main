import { Routes } from '@angular/router';

// Import all your components here as you create them
import { HomeComponent } from './pages/home/home.component';
import { AboutComponent } from './features/about/about.component';
import { ContactComponent } from './features/contact/contact.component';
import { FaqComponent } from './pages/faq/faq.component';
import { BusinessServicesComponent } from './features/business-services/business-services.component';
import { CorporationTaxComponent } from './features/corporation-tax/corporation-tax.component';
import { VatReturnsComponent } from './features/vat-returns/vat-returns.component';
import { PayrollCisComponent } from './features/payroll-cis/payroll-cis.component';
import { BookkeepingComponent } from './features/bookkeeping/bookkeeping.component';
import { YearEndAccountsComponent } from './features/year-end-accounts/year-end-accounts.component';
import { ManagementAccountsComponent } from './features/management-accounts/management-accounts.component';
import { BusinessTaxPlanningComponent } from './features/business-tax-planning/business-tax-planning.component';

// Personal services components
import { PersonalServicesComponent } from './features/personal-services/personal-services.component';
import { SelfAssessmentComponent } from './features/personal-services/self-assessment.component';
import { CapitalGainsTaxComponent } from './features/personal-services/capital-gains-tax.component';
import { PersonalTaxPlanningComponent } from './features/personal-services/personal-tax-planning.component';
import { PersonalCisComponent } from './features/personal-services/personal-cis.component';
import { MakingTaxDigitalComponent } from './features/personal-services/making-tax-digital.component';

// Additional business services
import { CompaniesHouseComponent } from './features/business-services/companies-house.component';
import { BookConsultationComponent } from './pages/book-consultation/book-consultation.component';

// Admin components
import { LoginComponent } from './features/admin/login/login.component';
import { SignupComponent } from './features/admin/signup/signup.component';
import { DashboardComponent } from './features/admin/dashboard/dashboard.component';

// Error pages
import { Error404Component } from './pages/error-404/error-404.component';
import { Error403Component } from './pages/error-403/error-403.component';
import { Error500Component } from './pages/error-500/error-500.component';

export const routes: Routes = [
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  { path: 'home', component: HomeComponent, title: 'Accountants in Birmingham | MNA Accounting' },
  { path: 'about', component: AboutComponent, title: 'About Us | MNA Accounting' },
  { path: 'contact', component: ContactComponent, title: 'Contact Us | MNA Accounting' },
  { path: 'book-consultation', component: BookConsultationComponent, title: 'Book a Free Consultation | MNA Accounting' },
  { path: 'faq', component: FaqComponent, title: 'FAQs | MNA Accounting' },

  // Admin Routes
  { path: 'admin/login', component: LoginComponent },
  { path: 'admin/signup', component: SignupComponent },
  { path: 'admin/dashboard', component: DashboardComponent },

  // Business Services Routes
  { path: 'business', component: BusinessServicesComponent, title: 'Business Services | MNA Accounting' },
  { path: 'business/corporation-tax', component: CorporationTaxComponent, title: 'Corporation Tax Accountants | MNA Accounting' },
  { path: 'business/vat-returns', component: VatReturnsComponent, title: 'VAT Returns | MNA Accounting' },
  { path: 'business/payroll-cis', component: PayrollCisComponent, title: 'Payroll & CIS | MNA Accounting' },
  { path: 'business/bookkeeping', component: BookkeepingComponent, title: 'Bookkeeping Services | MNA Accounting' },
  { path: 'business/year-end-accounts', component: YearEndAccountsComponent, title: 'Year End Accounts | MNA Accounting' },
  {
    path: 'business/management-accounts',
    component: ManagementAccountsComponent, title: 'Management Accounts | MNA Accounting',
  },
  { path: 'business/tax-planning', component: BusinessTaxPlanningComponent, title: 'Business Tax Planning | MNA Accounting' },
  { path: 'business/companies-house', component: CompaniesHouseComponent, title: 'Companies House Director Verification | MNA Accounting' },

  // Personal Services Routes
  { path: 'personal', component: PersonalServicesComponent, title: 'Personal Tax Services | MNA Accounting' },
  { path: 'personal/self-assessment', component: SelfAssessmentComponent, title: 'Self Assessment Accountants | MNA Accounting' },
  { path: 'personal/capital-gains-tax', component: CapitalGainsTaxComponent, title: 'Capital Gains Tax | MNA Accounting' },
  { path: 'personal/tax-planning', component: PersonalTaxPlanningComponent, title: 'Personal Tax Planning | MNA Accounting' },
  { path: 'personal/cis', component: PersonalCisComponent, title: 'CIS Refunds | MNA Accounting' },
  { path: 'personal/making-tax-digital', component: MakingTaxDigitalComponent, title: 'Making Tax Digital | MNA Accounting' },

  // Error Routes
  { path: 'error/403', component: Error403Component },
  { path: 'error/404', component: Error404Component },
  { path: 'error/500', component: Error500Component },

  // Wildcard route - must be last
  { path: '**', component: Error404Component },
];
