import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { IconComponent } from '../../components/icon/icon.component';

@Component({
  selector: 'app-bookkeeping',
  standalone: true,
  imports: [CommonModule, RouterModule, IconComponent],
  templateUrl: './bookkeeping.component.html',
  styleUrl: './bookkeeping.component.css',
})
export class BookkeepingComponent {
  services = [
    {
      icon: 'checkCircle',
      title: 'Day-to-Day Transaction Recording',
      description:
        'We track income, expenses, and bank activity to keep your records up to date.',
    },
    {
      icon: 'pound',
      title: 'Bank Reconciliation & Expense Tracking',
      description:
        'We ensure your accounts match your bank statements and help you monitor spending.',
    },
    {
      icon: 'fileText',
      title: 'Monthly Reports & Cash Flow Summaries',
      description:
        'Get clear insights into your financial health with regular reporting.',
    },
    {
      icon: 'calculator',
      title: 'Software Integration',
      description:
        'We work with platforms like Xero, QuickBooks, and FreeAgent to streamline your bookkeeping.',
    },
    {
      icon: 'fileText',
      title: 'Payables Report Preparation',
      description:
        'Stay on top of your cash flow with clear, weekly reports outlining your outstanding supplier payments. We help you prioritise payments, manage due dates, and maintain strong supplier relationships.',
    },
  ];

  softwarePlatforms = [
    { name: 'Xero', icon: 'diamond' },
    { name: 'QuickBooks', icon: 'fileText' },
    { name: 'FreeAgent', icon: 'briefcase' },
    { name: 'Sage', icon: 'target' },
  ];

  benefits = [
    'Trusted by contractors and small to medium businesses',
    'Local expertise with clients across Birmingham, Coventry, Solihull, Warwickshire, Wolverhampton, London, and the wider West Midlands',
    'Available nationwide as your trusted online accountant',
    'Fixed-fee packages with no hidden costs',
    'Friendly, responsive service from a dedicated team',
  ];
}
