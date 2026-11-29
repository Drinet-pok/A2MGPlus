import { Component, inject } from '@angular/core';
import {expandirMenuService} from '../utils/expandir-menu'

@Component({
  selector: 'app-navbar',
  imports: [],
  templateUrl: './navbar.html',
  styleUrl: './navbar.scss',
})
export class Navbar {
  layout = inject(expandirMenuService);
}
