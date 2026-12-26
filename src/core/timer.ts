export class SessionClock {
  private start = 0;
  private accumulated = 0;
  private running = false;
  constructor(private now = () => performance.now()) {}
  resume() {
    if (!this.running) {
      this.start = this.now();
      this.running = true;
    }
  }
  pause() {
    if (this.running) {
      this.accumulated += this.now() - this.start;
      this.running = false;
    }
  }
  elapsed() {
    return this.accumulated + (this.running ? this.now() - this.start : 0);
  }
  remaining(duration: number) {
    return Math.max(0, duration * 1000 - this.elapsed());
  }
}
