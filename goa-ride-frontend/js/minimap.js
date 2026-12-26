/**
 * Goa Ride High-DPI Rotating Circular Mini-Map Radar:
 * Renders the Goa coastline, interconnected roads, landmarks, ambient traffic,
 * AI race rivals, pulsing waypoint pin (with off-edge rim guide), and player arrow.
 */
export class GoaMiniMap {
  constructor(canvas, mapData) {
    this.canvas = canvas;
    this.mapData = mapData;
  }

  render(vehicle, extras = {}) {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const size = Math.max(76, Math.round(rect.width || 110));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const target = Math.round(size * dpr);
    if (this.canvas.width !== target || this.canvas.height !== target) {
      this.canvas.width = target;
      this.canvas.height = target;
    }

    const ctx = this.canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const r = size * 0.5;
    const { traffic = [], rivals = [], waypoint = null, elapsed = 0 } = extras;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 1, 0, Math.PI * 2);
    ctx.clip();

    // Tropical turquoise sea backdrop
    ctx.fillStyle = '#126478';
    ctx.fillRect(0, 0, size, size);

    const zoom = size / 180;
    ctx.save();
    ctx.translate(r, r);
    ctx.rotate(vehicle.yaw - Math.PI);
    ctx.scale(zoom, zoom);
    ctx.translate(-vehicle.position.x, -vehicle.position.z);

    // Goa peninsula silhouette
    const coast = this.mapData.coastline;
    if (coast.length > 2) {
      ctx.beginPath();
      ctx.moveTo(coast[0].x, coast[0].z);
      for (let i = 1; i < coast.length; i++) ctx.lineTo(coast[i].x, coast[i].z);
      ctx.closePath();
      ctx.fillStyle = '#4e754a';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#e8c188';
      ctx.stroke();
    }

    // Roads
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const road of this.mapData.roads) {
      const pts = road.points;
      if (pts.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].z);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].z);
      if (road.closed) ctx.closePath();
      ctx.lineWidth = Math.max(4.5, road.width * 0.8);
      ctx.strokeStyle = 'rgba(255, 240, 210, 0.72)';
      ctx.stroke();
    }

    // Ambient Goan traffic dots
    for (const t of traffic) {
      ctx.beginPath();
      ctx.arc(t.x, t.z, t.type === 'bus' ? 4.2 : 2.8, 0, Math.PI * 2);
      ctx.fillStyle = t.type === 'taxi' ? '#ffc824' : '#ffffff';
      ctx.fill();
    }

    // Race rivals
    for (const rv of rivals) {
      ctx.beginPath();
      ctx.arc(rv.x, rv.z, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = rv.color;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#111';
      ctx.stroke();
    }

    // Pulsing Waypoint Target
    if (waypoint) {
      const pulse = 7.5 + Math.sin(elapsed * 6) * 2.4;
      ctx.beginPath();
      ctx.arc(waypoint.x, waypoint.z, pulse, 0, Math.PI * 2);
      ctx.strokeStyle = waypoint.color;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(waypoint.x, waypoint.z, 4.8, 0, Math.PI * 2);
      ctx.fillStyle = waypoint.color;
      ctx.fill();
    }

    ctx.restore();

    // Off-edge waypoint rim indicator so player always knows where to turn
    if (waypoint) {
      const dx = waypoint.x - vehicle.position.x;
      const dz = waypoint.z - vehicle.position.z;
      const rot = vehicle.yaw - Math.PI;
      const sx = (dx * Math.cos(rot) - dz * Math.sin(rot)) * zoom;
      const sy = (dx * Math.sin(rot) + dz * Math.cos(rot)) * zoom;
      const d = Math.hypot(sx, sy);
      if (d > r - 9) {
        const ex = r + (sx / d) * (r - 8);
        const ey = r + (sy / d) * (r - 8);
        ctx.beginPath();
        ctx.arc(ex, ey, 5.0, 0, Math.PI * 2);
        ctx.fillStyle = waypoint.color;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#1b1020';
        ctx.stroke();
      }
    }

    // Center Player Chevron
    ctx.save();
    ctx.translate(r, r);
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(5.8, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.8, 6);
    ctx.closePath();
    ctx.fillStyle = '#ff5e62';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#fff8ee';
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }
}
