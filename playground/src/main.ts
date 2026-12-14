import {
  ChangeDetectorRef,
  inject,
  Component,
  ElementRef,
  OnDestroy,
  ViewChild,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';

type Camera = 'wide' | 'side' | 'chase' | 'auto';
interface Rover {
  set(camera: Camera, focus: boolean, rocks: boolean, traffic: boolean): void;
  drive(): void;
  dispose(): void;
}

@Component({
  selector: 'smu-playground',
  templateUrl: './playground.html',
})
class Playground implements OnDestroy {
  private readonly changes = inject(ChangeDetectorRef);
  readonly clean = location.pathname.startsWith('/capture/');
  readonly game = !location.pathname.endsWith('/inbox');
  readonly shots = this.game
    ? [
        ['Establish', 'Wide view of the route'],
        ['Select convoy', 'Label both vehicles'],
        ['Track convoy', 'Follow from the side'],
        ['Chase', 'Follow the rover to the relay'],
        ['Auto camera', 'See around the rocks'],
        ['Crossing traffic', 'Follow the convoy past trucks'],
      ]
    : [
        ['Open ticket', 'Select a customer request'],
        ['Assign', 'Take ownership'],
        ['Resolve', 'Close the request'],
        ['Verify', 'Check the inbox count'],
      ];
  readonly tickets = [
    [
      'Update billing email',
      'Mina Chen',
      'Please send our next invoice to the new finance address on our account.',
    ],
    ['Missing receipt', 'Owen Bell', 'Could you resend the receipt for my last payment?'],
    ['Change plan', 'Ari Park', 'Can we move to a monthly plan at our next renewal?'],
  ];
  readonly levels = [0, 0, 0];
  selected = 0;
  shot = this.game && !this.clean ? 2 : 0;
  camera: Camera = this.shot ? 'side' : 'wide';
  focus = this.shot > 0;
  route: 'open' | 'rocks' | 'traffic' = 'open';
  changeRoute(route: typeof this.route) {
    this.route = route;
    if (this.showRecipe) void this.loadRecipe();
    this.view(this.camera, this.focus);
  }
  readonly angle = signal('side');
  readonly ready = signal(!this.game);
  readonly error = signal('');
  readonly motion = signal<'idle' | 'driving' | 'paused' | 'arrived'>('idle');
  readonly source = signal('');
  showRecipe = false;
  private rover?: Rover;
  private destroyed = false;
  @ViewChild('canvas') canvas?: ElementRef<HTMLCanvasElement>;

  get open() {
    return this.levels.filter((level) => level < 2).length;
  }
  get level() {
    return this.levels[this.selected];
  }
  get ticket() {
    return this.tickets[this.selected];
  }

  async ngAfterViewInit() {
    if (!this.canvas) return;
    try {
      const url = '/rover.js';
      const module = await import(/* @vite-ignore */ url);
      if (this.destroyed) return;
      this.rover = module.mount(this.canvas.nativeElement, {
        angle: (angle: string) => this.angle.set(angle),
        motion: (state: ReturnType<typeof this.motion>) => this.motion.set(state),
        select: () => {
          this.view(this.camera, true);
          // Raycasting happens in a native canvas listener outside Angular.
          this.changes.markForCheck();
        },
      });
      this.view(this.camera, this.focus);
      this.ready.set(true);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : String(err));
    }
  }
  ngOnDestroy() {
    this.destroyed = true;
    this.rover?.dispose();
  }
  view(camera: Camera, focus: boolean) {
    this.camera = camera;
    this.focus = focus;
    const shots = { wide: Number(focus), side: 2, chase: 3, auto: this.route === 'traffic' ? 5 : 4 };
    this.shot = shots[camera];
    this.rover?.set(camera, focus, this.route === 'rocks', this.route === 'traffic');
  }
  drive() {
    this.rover?.drive();
  }
  jump(i: number) {
    if (this.game) {
      this.route = i === 4 ? 'rocks' : i === 5 ? 'traffic' : 'open';
      if (this.showRecipe) void this.loadRecipe();
      this.view(i < 2 ? 'wide' : i === 2 ? 'side' : i === 3 ? 'chase' : 'auto', i > 0);
    } else {
      this.shot = i;
      this.levels[this.selected] = Math.min(i, 2);
    }
  }
  toggleRecipe() {
    this.showRecipe = !this.showRecipe;
    if (this.showRecipe) void this.loadRecipe();
  }
  private async loadRecipe() {
    const route = this.route;
    const name = this.game ? (route === 'traffic' ? 'traffic' : route === 'rocks' ? 'occlusion' : 'rover') : 'inbox';
    this.source.set('');
    try {
      const result = await fetch('/recipes/' + name + '.video.mjs');
      if (!result.ok) throw new Error();
      const text = await result.text();
      if (route === this.route) this.source.set(text);
    } catch {
      if (route === this.route) this.source.set('Could not load the recipe.');
    }
  }
}

bootstrapApplication(Playground, { providers: [provideZonelessChangeDetection()] });
