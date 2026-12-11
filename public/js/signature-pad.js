export class SignaturePad {
  constructor(canvas, hintEl) {
    this.canvas = canvas;
    this.hintEl = hintEl;
    this.ctx = canvas.getContext("2d");
    this.drawing = false;
    this.hasInk = false;
    this.points = [];
    this._resize();
    this._bind();
    window.addEventListener("resize", () => this._resize());
  }

  _resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const dataUrl = this.hasInk ? this.canvas.toDataURL() : null;

    this.canvas.width  = Math.round(rect.width  * dpr);
    this.canvas.height = Math.round(rect.height * dpr);

    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.scale(dpr, dpr);
    this.ctx.lineWidth = 2.2;
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";
    this.ctx.strokeStyle = "#0f172a";

    if (dataUrl) {
      const img = new Image();
      img.onload = () => this.ctx.drawImage(img, 0, 0, rect.width, rect.height);
      img.src = dataUrl;
    }
  }

  _pos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const src = e.touches ? e.touches[0] : e;
    return { x: src.clientX - rect.left, y: src.clientY - rect.top };
  }

  _bind() {
    const start = (e) => {
      e.preventDefault();
      this.drawing = true;
      this.hasInk = true;
      if(this.hintEl) this.hintEl.style.display = "none";
      const p = this._pos(e);
      this.points = [p];
      this.ctx.beginPath();
      this.ctx.moveTo(p.x, p.y);
    };
    const move = (e) => {
      if (!this.drawing) return;
      e.preventDefault();
      const p = this._pos(e);
      const last = this.points[this.points.length - 1];
      const mid  = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
      this.ctx.quadraticCurveTo(last.x, last.y, mid.x, mid.y);
      this.ctx.stroke();
      this.points.push(p);
    };
    const end = () => { this.drawing = false; this.points = []; };

    this.canvas.addEventListener("mousedown", start);
    this.canvas.addEventListener("mousemove", move);
    window.addEventListener("mouseup", end);
    this.canvas.addEventListener("touchstart", start, { passive: false });
    this.canvas.addEventListener("touchmove",  move,  { passive: false });
    this.canvas.addEventListener("touchend",   end);
  }

  clear() {
    const rect = this.canvas.getBoundingClientRect();
    this.ctx.clearRect(0, 0, rect.width, rect.height);
    this.hasInk = false;
    this.points = [];
    if(this.hintEl) this.hintEl.style.display = "block";
  }

  isEmpty() { return !this.hasInk; }

  toBlob() {
    return new Promise((resolve, reject) => {
      this.canvas.toBlob(b => b ? resolve(b) : reject(new Error("Export failed")), "image/png");
    });
  }
}