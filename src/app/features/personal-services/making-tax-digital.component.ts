import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { IconComponent } from '../../components/icon/icon.component';

@Component({
  selector: 'app-making-tax-digital',
  standalone: true,
  imports: [CommonModule, RouterModule, IconComponent],
  templateUrl: './making-tax-digital.component.html',
  styleUrls: ['./making-tax-digital.component.css'],
})
export class MakingTaxDigitalComponent {
  services = [
    {
      icon: 'fileCheck',
      title: 'Making Tax Digital registration and setup',
      description: 'Expert guidance on registering with HMRC for Making Tax Digital compliance.',
    },
    {
      icon: 'cloud',
      title: 'Cloud accounting software support',
      description: 'We help you choose, set up and configure cloud-based accounting software to streamline your tax submissions.',
    },
    {
      icon: 'book',
      title: 'Digital bookkeeping and record keeping',
      description: 'Keep accurate digital records that are ready for quarterly HMRC submissions.',
    },
    {
      icon: 'calendar',
      title: 'Quarterly HMRC submissions',
      description: 'We handle your quarterly submissions, ensuring timely compliance with MTD requirements.',
    },
    {
      icon: 'checkCircle',
      title: 'Tax compliance reviews',
      description: 'Regular reviews of your records to ensure full compliance with MTD requirements.',
    },
    {
      icon: 'messageCircle',
      title: 'Ongoing advice and support',
      description: 'Dedicated support to help you maintain compliance and optimise your tax position.',
    },
    {
      icon: 'fileText',
      title: 'Xero, QuickBooks and cloud accounting assistance',
      description: 'Hands-on help with Xero, QuickBooks and other cloud accounting software, from setup to everyday use.',
    },
  ];

  softwarePlatforms = [
    { name: 'Xero', icon: 'diamond' },
    { name: 'QuickBooks', icon: 'fileText' },
    { name: 'Cloud accounting', icon: 'cloud' },
  ];

  benefits = [
    'Affordable fixed-fee packages',
    'AAT Licensed Accountancy Practice',
    'Expert support throughout the year',
    'Full remote service available across the UK',
  ];

  whoNeeds = [
    'Self-employed traders and contractors',
    'Partnerships and joint ventures',
    'Small business owners',
    'Landlords with rental income',
    'Directors of limited companies',
  ];
}
