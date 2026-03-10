'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

type ApiCallEvent = {
  id: string;
  project: string;
  timestamp: number;
  source: 'browser' | 'server';
  page: string;
  method: string;
  url: string;
  path: string;
  status: number;
  durationMs: number;
};

type EndpointSummary = {
  endpoint: string;
  count: number;
  tps1m: number;
  avgMs: number;
  p95Ms: number;
  errorRate: number;
};

type DashboardResponse = {
  project: string;
  currentTps: number;
  avgTps1m: number;
  requestsLastMinute: number;
  totalRequests: number;
  recent: ApiCallEvent[];
  endpoints: EndpointSummary[];
  projects: string[];
};

type PlotPoint = {
  event: ApiCallEvent;
  x: number;
  y: number;
};

type DragState = {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
};

const WINDOW_MS = 60_000;
const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 320;
const PLOT_LEFT = 54;
const PLOT_RIGHT = 16;
const PLOT_TOP = 16;
const PLOT_BOTTOM = 34;

function ms(value: number) {
  return `${Math.round(value)} ms`;
}

function tps(value: number) {
  return value.toFixed(2);
}

function statusClass(status: number) {
  if (status >= 500) return 'bad';
  if (status >= 400) return 'warn';
  return 'good';
}

function roundUp(value: number) {
  if (value <= 100) return 100;
  if (value <= 500) return 500;
  if (value <= 1000) return 1000;
  return Math.ceil(value / 500) * 500;
}

function percentile(values: number[], ratio: number) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1);
  return sorted[index];
}

function toViewBoxCoord(event: React.PointerEvent<SVGSVGElement>, svg: SVGSVGElement) {
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;

  const ctm = svg.getScreenCTM();
  if (!ctm) {
    return { x: 0, y: 0 };
  }

  const local = point.matrixTransform(ctm.inverse());

  return {
    x: Math.max(0, Math.min(VIEW_WIDTH, local.x)),
    y: Math.max(0, Math.min(VIEW_HEIGHT, local.y))
  };
}

export default function MonitorDashboard() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [project, setProject] = useState<string>('');
  const [now, setNow] = useState<number>(Date.now());
  const [drag, setDrag] = useState<DragState | null>(null);
  const [selectedEvents, setSelectedEvents] = useState<ApiCallEvent[]>([]);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      const query = project ? `?project=${encodeURIComponent(project)}` : '';
      const res = await fetch(`/api/dashboard${query}`, { cache: 'no-store' });
      if (!res.ok) return;

      const payload = (await res.json()) as DashboardResponse;
      if (!active) return;

      setData(payload);
      if (!project && payload.projects.length > 0 && payload.project === 'ALL') {
        setProject(payload.projects[0]);
      }
    }

    load();
    const timer = setInterval(load, 3000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [project]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  const plotContext = useMemo(() => {
    const recent = (data?.recent ?? []).filter((item) => item.timestamp >= now - WINDOW_MS);

    const plotWidth = VIEW_WIDTH - PLOT_LEFT - PLOT_RIGHT;
    const plotHeight = VIEW_HEIGHT - PLOT_TOP - PLOT_BOTTOM;
    const maxDuration = roundUp(Math.max(100, ...recent.map((item) => item.durationMs)));

    const points: PlotPoint[] = recent.map((event) => {
      const ratioX = (event.timestamp - (now - WINDOW_MS)) / WINDOW_MS;
      const ratioY = Math.min(Math.max(event.durationMs / maxDuration, 0), 1);

      return {
        event,
        x: PLOT_LEFT + ratioX * plotWidth,
        y: PLOT_TOP + (1 - ratioY) * plotHeight
      };
    });

    return {
      recent,
      points,
      maxDuration,
      plotWidth,
      plotHeight
    };
  }, [data?.recent, now]);

  const dragRect = useMemo(() => {
    if (!drag) return null;
    const x = Math.min(drag.startX, drag.currentX);
    const y = Math.min(drag.startY, drag.currentY);
    const width = Math.abs(drag.startX - drag.currentX);
    const height = Math.abs(drag.startY - drag.currentY);
    return { x, y, width, height };
  }, [drag]);

  const selectedSummary = useMemo(() => {
    if (selectedEvents.length === 0) {
      return { avg: 0, max: 0, p95: 0 };
    }

    const durations = selectedEvents.map((item) => item.durationMs);
    const avg = durations.reduce((sum, item) => sum + item, 0) / durations.length;
    const max = Math.max(...durations);
    const p95 = percentile(durations, 0.95);

    return { avg, max, p95 };
  }, [selectedEvents]);

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current) return;

    const point = toViewBoxCoord(event, svgRef.current);
    setDrag({ startX: point.x, startY: point.y, currentX: point.x, currentY: point.y });
    svgRef.current.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current || !drag) return;

    const point = toViewBoxCoord(event, svgRef.current);
    setDrag((prev) => (prev ? { ...prev, currentX: point.x, currentY: point.y } : null));
  };

  const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!svgRef.current || !drag) return;

    const point = toViewBoxCoord(event, svgRef.current);
    const x1 = Math.min(drag.startX, point.x);
    const x2 = Math.max(drag.startX, point.x);
    const y1 = Math.min(drag.startY, point.y);
    const y2 = Math.max(drag.startY, point.y);

    const width = x2 - x1;
    const height = y2 - y1;

    if (width < 6 || height < 6) {
      setSelectedEvents([]);
      setDrag(null);
      return;
    }

    const selected = plotContext.points
      .filter((p) => p.x >= x1 && p.x <= x2 && p.y >= y1 && p.y <= y2)
      .map((p) => p.event)
      .sort((a, b) => b.timestamp - a.timestamp);

    setSelectedEvents(selected);
    setDrag(null);
  };

  return (
    <section className="dashboard">
      <div className="panel">
        <div className="panel-head">
          <h2>Traffic & TPS</h2>
          <select value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">All Projects</option>
            {data?.projects.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>

        <div className="cards">
          <article className="card">
            <h3>Current TPS (1s)</h3>
            <p className="value">{data ? tps(data.currentTps) : '0.00'}</p>
          </article>
          <article className="card">
            <h3>Avg TPS (1m)</h3>
            <p className="value">{data ? tps(data.avgTps1m) : '0.00'}</p>
          </article>
          <article className="card">
            <h3>Requests (1m)</h3>
            <p className="value">{data?.requestsLastMinute ?? 0}</p>
          </article>
          <article className="card">
            <h3>Total Requests</h3>
            <p className="value">{data?.totalRequests ?? 0}</p>
          </article>
        </div>
      </div>

      <div className="panel">
        <h2>Endpoint Table (Last 1 Minute)</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Endpoint</th>
                <th>Count</th>
                <th>TPS(1m)</th>
                <th>Avg</th>
                <th>P95</th>
                <th>Error%</th>
              </tr>
            </thead>
            <tbody>
              {data?.endpoints.length ? (
                data.endpoints.map((item) => (
                  <tr key={item.endpoint}>
                    <td>{item.endpoint}</td>
                    <td>{item.count}</td>
                    <td>{tps(item.tps1m)}</td>
                    <td>{ms(item.avgMs)}</td>
                    <td>{ms(item.p95Ms)}</td>
                    <td>{item.errorRate.toFixed(1)}%</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty-cell">
                    No API events yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel">
        <h2>Recent API Calls (Scatter)</h2>
        <p className="note graph-note">X: time (latest 60s), Y: response time(ms). Drag to select range.</p>
        <svg
          ref={svgRef}
          className="scatter"
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          preserveAspectRatio="none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => setDrag(null)}
        >
          <line x1={PLOT_LEFT} y1={PLOT_TOP} x2={PLOT_LEFT} y2={VIEW_HEIGHT - PLOT_BOTTOM} className="axis" />
          <line
            x1={PLOT_LEFT}
            y1={VIEW_HEIGHT - PLOT_BOTTOM}
            x2={VIEW_WIDTH - PLOT_RIGHT}
            y2={VIEW_HEIGHT - PLOT_BOTTOM}
            className="axis"
          />

          <text x={PLOT_LEFT - 8} y={PLOT_TOP + 10} className="axis-label" textAnchor="end">
            {Math.round(plotContext.maxDuration)}
          </text>
          <text
            x={PLOT_LEFT - 8}
            y={PLOT_TOP + plotContext.plotHeight / 2 + 4}
            className="axis-label"
            textAnchor="end"
          >
            {Math.round(plotContext.maxDuration / 2)}
          </text>
          <text x={PLOT_LEFT - 8} y={VIEW_HEIGHT - PLOT_BOTTOM + 4} className="axis-label" textAnchor="end">
            0
          </text>

          <text x={PLOT_LEFT} y={VIEW_HEIGHT - 8} className="axis-label">
            {new Date(now - WINDOW_MS).toLocaleTimeString()}
          </text>
          <text x={VIEW_WIDTH - PLOT_RIGHT} y={VIEW_HEIGHT - 8} className="axis-label" textAnchor="end">
            {new Date(now).toLocaleTimeString()}
          </text>

          {plotContext.points.map((point) => (
            <circle
              key={`${point.event.id}-${point.event.timestamp}`}
              cx={point.x}
              cy={point.y}
              r={4}
              className={`dot ${statusClass(point.event.status)}`}
            />
          ))}

          {dragRect && <rect x={dragRect.x} y={dragRect.y} width={dragRect.width} height={dragRect.height} className="selection" />}
        </svg>

        <h3 className="selected-title">Selected Calls ({selectedEvents.length})</h3>
        <div className="cards selected-summary">
          <article className="card">
            <h3>Selected Avg</h3>
            <p className="value">{ms(selectedSummary.avg)}</p>
          </article>
          <article className="card">
            <h3>Selected Max</h3>
            <p className="value">{ms(selectedSummary.max)}</p>
          </article>
          <article className="card">
            <h3>Selected P95</h3>
            <p className="value">{ms(selectedSummary.p95)}</p>
          </article>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Project</th>
                <th>Source</th>
                <th>Method</th>
                <th>Path</th>
                <th>Status</th>
                <th>Duration</th>
                <th>Page</th>
              </tr>
            </thead>
            <tbody>
              {selectedEvents.length ? (
                selectedEvents.map((event) => (
                  <tr key={`selected-${event.id}-${event.timestamp}`}>
                    <td>{new Date(event.timestamp).toLocaleTimeString()}</td>
                    <td>{event.project}</td>
                    <td>{event.source}</td>
                    <td>{event.method}</td>
                    <td>{event.path}</td>
                    <td>
                      <span className={`badge ${statusClass(event.status)}`}>{event.status || '-'}</span>
                    </td>
                    <td>{ms(event.durationMs)}</td>
                    <td>{event.page || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="empty-cell">
                    Drag a range on the graph to inspect points as table rows.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
