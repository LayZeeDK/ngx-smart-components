import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgxSmartComponents } from './ngx-smart-components';

describe('NgxSmartComponents', () => {
  let component: NgxSmartComponents;
  let fixture: ComponentFixture<NgxSmartComponents>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NgxSmartComponents],
    }).compileComponents();

    fixture = TestBed.createComponent(NgxSmartComponents);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
