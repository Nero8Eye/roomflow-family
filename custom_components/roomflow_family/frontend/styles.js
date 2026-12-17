/* Stylesheets: SHARED_STYLES (including buttons, forms and dialogs) are used by the panel and the dashboard card, PANEL_STYLES only by the panel. */

export const SHARED_STYLES = `
.rf {
  --rf-accent: var(--primary-color, #03a9f4);
  --rf-line: var(--divider-color, #e0e0e0);
  --rf-card: var(--card-background-color, #fff);
  --rf-bg: var(--primary-background-color, #fafafa);
  --rf-text: var(--primary-text-color, #212121);
  --rf-muted: var(--secondary-text-color, #727272);
  --rf-ok: #43a047;
  --rf-warn: #f9a825;
  --rf-bad: #e53935;
  color: var(--rf-text);
  font-family: var(--paper-font-body1_-_font-family, Roboto, sans-serif);
  font-size: 14px;
}
.rf * { box-sizing: border-box; }
.rf h2 { margin: 0 0 4px; font-size: 18px; font-weight: 500; }
.rf h3 { margin: 0 0 8px; font-size: 15px; font-weight: 500; }
.rf .muted { color: var(--rf-muted); }
.rf .small { font-size: 12px; }
.rf .empty { padding: 32px 16px; text-align: center; color: var(--rf-muted); }

.rf .panel-card {
  background: var(--rf-card);
  border: 1px solid var(--rf-line);
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 16px;
}

/* lineup */
.rf .lineup { display: flex; align-items: flex-start; gap: 4px; overflow-x: auto; padding: 4px 0 8px; }
.rf .ruler-wrap { flex: none; margin-top: 2px; }
.rf .ruler-major { stroke: var(--rf-muted); stroke-width: 1.2; }
.rf .ruler-minor { stroke: var(--rf-line); stroke-width: 1; }
.rf .ruler-label { fill: var(--rf-muted); font-size: 10px; }
.rf .column {
  flex: none; width: 140px; display: flex; flex-direction: column; align-items: center;
  background: none; border: 2px solid transparent; border-radius: 12px; padding: 0 0 8px;
  color: inherit; font: inherit; cursor: pointer;
}
.rf .column:hover { background: color-mix(in srgb, var(--person-color) 8%, transparent); }
.rf .column.selected { border-color: var(--person-color); background: color-mix(in srgb, var(--person-color) 10%, transparent); }
.rf .figure-svg { display: block; overflow: visible; }
.rf .fig-body {
  fill: color-mix(in srgb, var(--person-color) 22%, var(--rf-card));
  stroke: color-mix(in srgb, var(--person-color) 72%, #000);
  stroke-width: 1.7px; stroke-linejoin: round; vector-effect: non-scaling-stroke;
}
.rf .fig-detail {
  fill: none; stroke: color-mix(in srgb, var(--person-color) 72%, #000);
  stroke-width: 1.2px; stroke-linecap: round; vector-effect: non-scaling-stroke;
}
.rf .fig-hair { fill: color-mix(in srgb, var(--person-color) 62%, #000); stroke: none; }
.rf .fig-dot { fill: color-mix(in srgb, var(--person-color) 72%, #000); }
.rf .fig-diaper {
  fill: var(--rf-card); stroke: color-mix(in srgb, var(--person-color) 72%, #000);
  stroke-width: 1.4px; vector-effect: non-scaling-stroke; stroke-linejoin: round;
}
.rf .fig-shadow { fill: rgba(0, 0, 0, 0.09); }
.rf .measure-line { stroke: #e53935; stroke-width: 1.5px; stroke-dasharray: 5 3; vector-effect: non-scaling-stroke; }
.rf .help { display: flex; gap: 14px; align-items: center; padding: 10px 12px; border: 1px solid var(--rf-line); border-radius: 10px; background: var(--rf-bg); }
.rf .help-figure { flex: none; width: 150px; display: flex; justify-content: center; }
.rf .help-svg { display: block; height: 150px; width: auto; max-width: 150px; overflow: hidden; }
.rf .help-body { min-width: 0; }
.rf .help-title { font-weight: 600; font-size: 13px; margin-bottom: 4px; }
.rf .help-body p { margin: 0; font-size: 13px; line-height: 1.45; }
.rf .help-line { stroke: #e53935; stroke-width: 2.5px; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.rf .help-ring { fill: none; stroke: #e53935; stroke-width: 1.8px; stroke-dasharray: 5 3; vector-effect: non-scaling-stroke; }
.rf .help-zones { opacity: 0.4; }
.rf .help-zone { fill: #e53935; }
.rf .help-shape { fill: color-mix(in srgb, var(--person-color, var(--rf-accent)) 22%, var(--rf-card)); stroke: color-mix(in srgb, var(--person-color, var(--rf-accent)) 72%, #000); stroke-width: 1.6px; stroke-linejoin: round; }
.rf .help-shape.accent { fill: color-mix(in srgb, #e53935 30%, var(--rf-card)); }
.rf .help-ring-band { fill: #e53935; }
.rf .help-curve { fill: none; stroke: color-mix(in srgb, var(--person-color, var(--rf-accent)) 72%, #000); stroke-width: 6px; stroke-linecap: round; }
.rf .help-ground { stroke: var(--rf-line); stroke-width: 2px; }
.rf .help-dot { fill: #e53935; }
.rf .help-caption { fill: var(--rf-muted); font-size: 12px; }
.rf .detail-svg { display: block; width: 100%; max-width: 640px; height: auto; margin: 0 auto; }
.rf .leader { fill: none; stroke: var(--rf-muted); stroke-width: 0.9; opacity: 0.75; }
.rf .measure-tag { cursor: pointer; outline: none; }
.rf .tag-hit { fill: transparent; }
.rf .measure-tag:hover .tag-hit, .rf .measure-tag:focus .tag-hit { fill: color-mix(in srgb, var(--rf-accent) 14%, transparent); }
.rf .tag-name { fill: var(--rf-muted); font-size: 10px; }
.rf .tag-value { fill: var(--rf-text); font-size: 12.5px; font-weight: 600; }
.rf .dimension { stroke: var(--rf-muted); stroke-width: 1.2; }
.rf .dimension-label { fill: var(--rf-muted); font-size: 11.5px; font-weight: 600; }
.rf .ground { stroke: var(--rf-line); stroke-width: 2; }
.rf .height-label { fill: var(--rf-text); font-size: 11px; font-weight: 600; }
.rf .measure-label { fill: var(--rf-muted); font-size: 10.5px; }
.rf .leader { stroke: var(--rf-muted); stroke-width: 0.8; opacity: 0.7; }
.rf .fruit { font-size: 56px; }
.rf .column-name { display: flex; align-items: center; gap: 6px; font-weight: 600; margin-top: 4px; }
.rf .column-sub, .rf .column-hint { font-size: 12px; color: var(--rf-muted); text-align: center; }
.rf .avatar {
  display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%;
  background: var(--person-color); color: #fff; font-size: 10px; font-weight: 700;
}
.rf .chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; margin-top: 6px; padding: 0 6px; }
.rf .chip { font-size: 11px; padding: 2px 8px; border-radius: 10px; background: color-mix(in srgb, var(--person-color, var(--rf-accent)) 16%, transparent); }

/* charts */
.rf .chart { width: 100%; height: auto; max-height: 340px; display: block; }
.rf .chart .grid { stroke: var(--rf-line); stroke-width: 1; }
.rf .chart .grid-x { stroke-dasharray: 2 4; }
.rf .chart .axis { stroke: var(--rf-muted); stroke-width: 1; }
.rf .chart .tick { fill: var(--rf-muted); font-size: 11px; }
.rf .chart .axis-title { fill: var(--rf-muted); font-size: 11px; }
.rf .chart .band { fill: var(--rf-accent); opacity: 0.1; }
.rf .chart .band-inner { fill: var(--rf-accent); opacity: 0.14; }
.rf .chart .ref-line { stroke: var(--rf-muted); stroke-width: 1; opacity: 0.7; }
.rf .chart .ref-median { stroke: var(--rf-muted); stroke-width: 1.6; stroke-dasharray: 5 3; opacity: 0.9; }
.rf .chart .line-label { fill: var(--rf-muted); font-size: 10px; }
.rf .chart .data-line { stroke-width: 2.4; stroke-linejoin: round; stroke-linecap: round; }
.rf .chart .data-point { stroke: var(--rf-card); stroke-width: 2; }
.rf .chart .data-point.clickable { cursor: pointer; }
.rf .chart .vline { stroke: var(--rf-accent); stroke-width: 1.4; stroke-dasharray: 4 3; }
.rf .chart .vline-label { fill: var(--rf-accent); font-size: 11px; }
.rf .chart .xband { fill: var(--rf-accent); opacity: 0.05; }
.rf .chart .xband-alt { fill: var(--rf-accent); opacity: 0.1; }
.rf .chart .xband-label { fill: var(--rf-muted); font-size: 10px; }

/* summaries */
.rf .values { margin-top: 10px; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.rf .value-card { border: 1px solid var(--rf-line); border-radius: 10px; padding: 10px 12px; background: var(--rf-bg); }
.rf .value-card .label { font-size: 12px; color: var(--rf-muted); }
.rf .value-card .number { font-size: 20px; font-weight: 600; margin: 2px 0; }
.rf .value-card .sub { font-size: 12px; color: var(--rf-muted); }
.rf .badge { display: inline-block; font-size: 11px; font-weight: 600; padding: 1px 8px; border-radius: 10px; color: #fff; background: var(--rf-ok); }
.rf .badge.edge { background: var(--rf-warn); color: #3e2f00; }
.rf .badge.outside { background: var(--rf-bad); }
.rf .badge.none { display: none; }
.rf .badge.plain { background: none; color: var(--rf-muted); border: 1px solid var(--rf-line); font-weight: 500; }
.rf .values + .hint { margin-top: 8px; }
.rf .values ~ .hint { margin-top: 2px; }
.rf .values + .hint { margin-top: 8px; }
.rf h4 { margin: 12px 0 6px; font-size: 13px; color: var(--rf-muted); font-weight: 600; }
.rf .diary-event { display: flex; align-items: center; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--rf-line); }
.rf .diary-icon { width: 24px; text-align: center; }
.rf .diary-time { width: 44px; color: var(--rf-muted); font-variant-numeric: tabular-nums; }
.rf .diary-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.rf .alert { color: var(--rf-bad); font-size: 12px; margin-top: 4px; font-weight: 600; }
.rf .legend { display: flex; gap: 14px; flex-wrap: wrap; font-size: 12px; color: var(--rf-muted); margin-top: 6px; }

/* pregnancy */
.rf .preg { display: grid; grid-template-columns: 180px 1fr; gap: 20px; align-items: center; }
.rf .ring { width: 180px; height: 180px; }
.rf .ring-track { stroke: var(--rf-line); }
.rf .ring-text { fill: var(--rf-text); text-anchor: middle; }
.rf .ring-week { font-size: 30px; font-weight: 700; }
.rf .ring-sub { font-size: 12px; fill: var(--rf-muted); }
.rf .preg-facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
.rf .fact .label { font-size: 12px; color: var(--rf-muted); }
.rf .fact .number { font-size: 17px; font-weight: 600; }
.rf .fruit-big { font-size: 40px; line-height: 1; }
.rf .trimesters { display: flex; gap: 4px; margin-top: 10px; }
.rf .trimesters span { flex: 1; text-align: center; font-size: 11px; padding: 3px 0; border-radius: 6px; background: var(--rf-bg); color: var(--rf-muted); border: 1px solid var(--rf-line); }
.rf .trimesters span.on { background: var(--rf-accent); color: #fff; border-color: var(--rf-accent); }
@media (max-width: 560px) {
  .rf .preg { grid-template-columns: 1fr; justify-items: center; }
  .rf .preg-facts { width: 100%; }
}
.quick-row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
button.quick { font: inherit; padding: 10px 16px; border-radius: 12px; border: 1px solid var(--rf-line); background: var(--rf-bg); color: var(--rf-text); cursor: pointer; }
button.quick:hover { border-color: var(--rf-accent); }
.rf .sleep-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-top: 8px; }
.rf .sleep-status { font-size: 16px; font-weight: 600; }
.rf .sleep-status.asleep { color: var(--rf-accent); }
.rf button.sleep-toggle { background: var(--rf-accent); border-color: var(--rf-accent); color: #fff; font-weight: 600; }
.rf .sleep-next { margin-top: 12px; border: 1px solid var(--rf-line); border-radius: 12px; padding: 12px 14px; background: var(--rf-bg); }
.rf .sleep-next.overdue { border-color: var(--rf-warn); }
.rf .sleep-next .label { font-size: 12px; color: var(--rf-muted); }
.rf .sleep-next .number { font-size: 24px; font-weight: 700; margin: 2px 0; }
.rf .sleep-next .sub { color: var(--rf-muted); }
.rf .sleep-facts { margin-top: 8px; }
.rf .sleep-chart { width: 100%; max-width: 480px; display: block; margin-top: 8px; }
.rf .sleep-chart .bar-night { fill: var(--rf-accent); }
.rf .sleep-chart .bar-nap { fill: var(--rf-warn); }
.rf .sleep-chart .bar-range { fill: var(--rf-ok); opacity: 0.15; }
.rf .sleep-chart .bar-label { font-size: 8px; fill: var(--rf-muted); }
.rf .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; font-size: 12px; color: var(--rf-muted); margin-top: 4px; }
.rf .legend .key { display: inline-block; width: 10px; height: 10px; border-radius: 2px; }
.rf .legend .key.night { background: var(--rf-accent); }
.rf .legend .key.nap { background: var(--rf-warn); }
.rf .legend .key.range { background: var(--rf-ok); opacity: 0.4; }
.hint { font-size: 12px; color: var(--rf-muted); margin: 0; }
.hint.warn { color: var(--rf-bad); }
button.primary, button.secondary, button.danger, button.icon {
  font: inherit; border-radius: 8px; padding: 8px 16px; cursor: pointer; border: 1px solid var(--rf-line);
  background: var(--rf-card); color: var(--rf-text);
}
button.primary { background: var(--rf-accent); border-color: var(--rf-accent); color: #fff; font-weight: 500; }
button.danger { color: var(--rf-bad); border-color: var(--rf-bad); }
button.icon { padding: 4px 10px; }
button:disabled { opacity: 0.5; cursor: default; }
.row-actions { display: flex; gap: 6px; justify-content: flex-end; flex-wrap: wrap; }
.toolbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 12px; }
.toolbar .grow { flex: 1; }

select, input, textarea {
  font: inherit; color: var(--rf-text); background: var(--rf-bg); border: 1px solid var(--rf-line);
  border-radius: 8px; padding: 8px 10px; min-width: 0; width: 100%;
}
select:focus, input:focus, textarea:focus { outline: 2px solid var(--rf-accent); outline-offset: -1px; }
label.field { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--rf-muted); }
label.check { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--rf-text); }
label.check input { width: auto; }
.form-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; }
.form-grid .wide { grid-column: 1 / -1; }
.error { color: var(--rf-bad); font-size: 13px; min-height: 18px; }
.checks { display: flex; gap: 24px; }
dialog {
  border: none; border-radius: 14px; padding: 0; background: var(--rf-card); color: var(--rf-text);
  width: min(560px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); box-shadow: 0 8px 32px rgba(0,0,0,.35);
}
dialog::backdrop { background: rgba(0,0,0,.45); }
dialog form { display: flex; flex-direction: column; max-height: calc(100dvh - 24px); }
dialog header { padding: 16px 20px 0; font-size: 18px; font-weight: 500; }
dialog .body { padding: 12px 20px; overflow: auto; display: flex; flex-direction: column; gap: 12px; }
dialog footer { padding: 12px 20px 16px; display: flex; gap: 8px; justify-content: flex-end; }
dialog fieldset { border: 1px solid var(--rf-line); border-radius: 10px; padding: 10px 12px 12px; margin: 0; }
dialog legend { font-size: 12px; color: var(--rf-muted); padding: 0 6px; }
.toast {
  position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); background: #323232; color: #fff;
  padding: 10px 18px; border-radius: 8px; z-index: 10; max-width: calc(100vw - 32px);
}
.toast.error { background: var(--rf-bad); }
.growth-review { margin-top: 8px; display: flex; flex-direction: column; gap: 2px; }
.growth-review .review.edge { color: #8a6400; }
.growth-review .review.outside { color: var(--rf-bad); font-weight: 600; }
.filters { display: flex; flex-direction: column; gap: 8px; margin: 10px 0; }
.filter-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.filter-label { font-size: 12px; color: var(--rf-muted); min-width: 86px; }
.filter-row .grow { flex: 1; }
.filter-row select.period { width: auto; padding: 4px 8px; }
button.fchip { font: inherit; font-size: 13px; padding: 4px 10px; border-radius: 16px; border: 1px solid var(--rf-line); background: var(--rf-card); color: var(--rf-text); cursor: pointer; }
button.fchip.on { border-color: var(--rf-accent); background: color-mix(in srgb, var(--rf-accent) 16%, var(--rf-card)); font-weight: 600; }
button.link { font: inherit; font-size: 13px; background: none; border: none; color: var(--rf-accent); cursor: pointer; padding: 4px; }
button.secondary.small { padding: 4px 10px; font-size: 13px; }
.rf .diary-time.none { opacity: 0.5; }
.rf .history .diary-text .badge { margin-left: 2px; }
.temp-chart-wrap { margin: 8px 0 12px; }
.temp-chart { width: 100%; display: block; }
.temp-chart .grid { stroke: var(--rf-line); stroke-width: 1; }
.temp-chart .axis { font-size: 10px; fill: var(--rf-muted); }
.temp-chart .band-fever { fill: var(--rf-bad); opacity: 0.1; }
.temp-chart .band-elevated { fill: var(--rf-warn); opacity: 0.14; }
.temp-chart .temp-line { fill: none; stroke: var(--rf-text); stroke-width: 1.5; opacity: 0.6; }
.temp-chart .temp-point { fill: var(--rf-ok); stroke: var(--rf-card); stroke-width: 1.5; }
.temp-chart .temp-point.edge { fill: var(--rf-warn); }
.temp-chart .temp-point.outside { fill: var(--rf-bad); }
.temp-chart .dose-line { stroke: var(--rf-accent); stroke-width: 1.5; stroke-dasharray: 4 3; }
.temp-chart .dose-label { font-size: 10px; fill: var(--rf-accent); font-weight: 600; }
.legend .key.fever { background: var(--rf-bad); opacity: 0.35; }
.legend .key.elevated { background: var(--rf-warn); opacity: 0.45; }
.legend .key.dose { background: none; border-left: 2px dashed var(--rf-accent); border-radius: 0; width: 0; height: 12px; margin-left: 4px; }
.meds .med-row, .cabinet-list .med-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--rf-line); flex-wrap: wrap; }
.med-row .diary-text { flex: 1; min-width: 160px; }
.cabinet-list { display: flex; flex-direction: column; }
.timers { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin: 8px 0 12px; }
.timer { border: 1px solid var(--rf-line); border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 6px; background: var(--rf-card); }
.timer.running { border-color: var(--rf-accent); box-shadow: 0 0 0 1px var(--rf-accent) inset; }
.timer-title { font-weight: 600; }
.timer-state { color: var(--rf-muted); }
.timer-state.on { color: var(--rf-accent); font-weight: 600; }
.timer .elapsed { font-size: 34px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.1; }
.timer .elapsed.none { color: var(--rf-muted); }
.timer-sides { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
button.timer-button { font: inherit; font-weight: 600; font-size: 16px; padding: 14px 10px; white-space: nowrap; border-radius: 12px; border: 1px solid var(--rf-accent); background: var(--rf-accent); color: #fff; cursor: pointer; }
button.timer-button.plain { background: var(--rf-card); color: var(--rf-text); border-color: var(--rf-line); }
button.timer-button.stop { background: var(--rf-bad); border-color: var(--rf-bad); }
.cat-left { --c: #f48fb1; } .cat-right { --c: #81c784; } .cat-breast { --c: #ce93d8; } .cat-bottle { --c: #ffb74d; }
.cat-solid { --c: #a1887f; } .cat-sleep { --c: #7986cb; } .cat-nap { --c: #b39ddb; } .cat-pumping { --c: #64b5f6; }
.cat-diaper { --c: #bcaaa4; } .cat-urine { --c: #fdd835; } .cat-stool { --c: #8d6e63; } .cat-activity { --c: #4db6ac; }
.cat-health { --c: #e57373; } .cat-other { --c: #90a4ae; } .cat-measure { --c: #f06292; }
.app { display: flex; flex-direction: column; gap: 12px; position: relative; padding-bottom: 4px; }
.app-header { display: flex; align-items: center; gap: 12px; }
.app-avatar { border-radius: 50%; object-fit: cover; flex: none; border: 3px solid var(--person-color, var(--rf-accent)); box-sizing: border-box; }
.app-avatar.initials { display: inline-flex; align-items: center; justify-content: center; background: var(--person-color, var(--rf-accent)); color: #fff; font-weight: 700; }
.app-title { flex: 1; min-width: 0; }
.app-name { font-size: 22px; font-weight: 700; color: var(--rf-accent); }
.app-person { font: inherit; font-size: 20px; font-weight: 700; color: var(--rf-accent); background: none; border: none; padding: 0; }
.app-age { color: var(--rf-muted); }
.app-bell { position: relative; font-size: 22px; background: none; border: none; cursor: pointer; padding: 6px; }
.app-badge { position: absolute; top: 0; right: 0; background: var(--rf-bad); color: #fff; font-size: 11px; border-radius: 9px; min-width: 18px; height: 18px; line-height: 18px; text-align: center; }
.app-card { background: var(--rf-card); border: 1px solid var(--rf-line); border-radius: 16px; padding: 12px 14px; }
.app-card h3 { margin: 0 0 8px; font-size: 16px; }
.start-row { display: flex; gap: 10px; overflow-x: auto; padding-bottom: 6px; scroll-snap-type: x proximity; }
.start-item { flex: none; width: 84px; display: flex; flex-direction: column; align-items: center; gap: 4px; background: none; border: none; cursor: pointer; color: var(--rf-text); font: inherit; scroll-snap-align: start; }
.round { width: 64px; height: 64px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 28px; background: color-mix(in srgb, var(--c, var(--rf-accent)) 28%, var(--rf-card)); border: 2px solid transparent; }
.round.small { width: 40px; height: 40px; font-size: 20px; flex: none; }
.start-item.running .round { background: var(--c); border-color: var(--rf-text); }
.start-item.running .round .elapsed { font-size: 13px; font-weight: 700; color: #000; font-variant-numeric: tabular-nums; }
.start-item.suggested .round { border-color: var(--c); box-shadow: 0 0 0 3px color-mix(in srgb, var(--c) 35%, transparent); }
.start-label { font-size: 12px; text-align: center; line-height: 1.2; }
.start-since { font-size: 11px; color: var(--rf-muted); }
.running-card { border-color: var(--rf-accent); }
.running-row { display: flex; align-items: center; gap: 10px; padding: 4px 0; }
.running-row .grow { flex: 1; }
.running-label { font-weight: 600; }
.elapsed.big { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; }
button.timer-button.small { padding: 10px 12px; font-size: 14px; }
.today-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 6px 12px; }
.today-item { display: flex; align-items: center; gap: 8px; }
.today-label { flex: 1; color: var(--rf-muted); }
.last-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.last-tile { border: 1px solid var(--rf-line); border-radius: 14px; padding: 10px; display: flex; flex-direction: column; gap: 8px; background: color-mix(in srgb, var(--rf-text) 4%, var(--rf-card)); }
.last-open { display: flex; align-items: center; gap: 8px; background: none; border: none; color: var(--rf-text); font: inherit; cursor: pointer; padding: 0; text-align: left; }
.last-open b { flex: 1; }
.last-icon { font-size: 20px; }
.chev { color: var(--rf-muted); font-size: 20px; }
.last-foot { display: flex; align-items: center; justify-content: space-between; color: var(--rf-muted); font-size: 13px; }
.last-add { font-size: 22px; line-height: 1; width: 32px; height: 32px; border-radius: 50%; border: 1px solid var(--rf-line); background: var(--rf-card); color: var(--rf-text); cursor: pointer; }
.app-fab { position: sticky; bottom: 70px; align-self: flex-end; margin-top: -8px; z-index: 3; font: inherit; font-weight: 700; border: none; border-radius: 28px; padding: 14px 22px; cursor: pointer; background: var(--rf-accent); color: #fff; box-shadow: 0 4px 14px rgba(0,0,0,.3); }
.app-nav { position: sticky; bottom: 0; z-index: 3; display: grid; grid-template-columns: repeat(5, 1fr); background: var(--rf-card); border-top: 1px solid var(--rf-line); margin: 0 -16px -16px; padding: 4px 0 8px; }
.app-nav button { background: none; border: none; color: var(--rf-muted); font: inherit; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 0; cursor: pointer; }
.app-nav button.on { color: var(--rf-accent); font-weight: 600; }
.nav-icon { font-size: 20px; }
.nav-label { font-size: 11px; }
.segmented { display: flex; background: color-mix(in srgb, var(--rf-text) 8%, var(--rf-card)); border-radius: 20px; padding: 3px; margin-bottom: 8px; overflow-x: auto; }
.segmented button { flex: 1; font: inherit; font-size: 13px; border: none; background: none; color: var(--rf-text); padding: 6px 10px; border-radius: 17px; cursor: pointer; white-space: nowrap; }
.segmented button.on { background: var(--rf-card); color: var(--rf-accent); font-weight: 600; box-shadow: 0 1px 3px rgba(0,0,0,.2); }
.day-grid { width: 100%; display: block; margin-top: 6px; }
.day-grid .night { fill: var(--rf-text); opacity: 0.07; }
.day-grid .hour { stroke: var(--rf-line); stroke-width: 0.5; }
.day-grid .hour.major { stroke-width: 1; }
.day-grid .hour-label { font-size: 7px; fill: var(--rf-muted); }
.day-grid .day-label { font-size: 9px; fill: var(--rf-text); }
.day-grid .day-label.sub { fill: var(--rf-muted); }
.day-grid .seg { fill: var(--c); }
.day-grid .seg.mark { opacity: 0.85; }
.day-grid .now { stroke: var(--rf-bad); stroke-width: 1.5; }
.dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: var(--c); margin-right: 6px; }
.stats-chart { width: 100%; display: block; }
.stats-chart .bar { fill: var(--c); }
.stats-chart .bar-label { font-size: 8px; fill: var(--rf-muted); }
.legend .key[class*="cat-"] { background: var(--c); opacity: 1; }
.stats h4 { margin: 12px 0 4px; }
.history-search { width: 100%; box-sizing: border-box; margin: 4px 0; }
.profile-head { display: flex; gap: 16px; align-items: center; }
.teeth-chart { width: 100%; max-width: 360px; display: block; margin: 0 auto; }
.teeth-chart .tooth rect { fill: none; stroke: var(--rf-muted); stroke-width: 1.2; stroke-dasharray: 3 2; opacity: 0.7; }
.teeth-chart .tooth.erupted rect { fill: #fff8e1; stroke: #8d6e63; stroke-width: 1.8; stroke-dasharray: none; opacity: 1; }
.teeth-chart .tooth.selected rect { fill: var(--rf-accent); stroke: var(--rf-accent); }
.teeth-chart .tooth.pick { cursor: pointer; }
.teeth-chart .jaw-label { font-size: 10px; fill: var(--rf-muted); }
dialog.picker .picker-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 10px; }
.picker-item { display: flex; flex-direction: column; align-items: center; gap: 4px; background: none; border: none; color: var(--rf-text); font: inherit; font-size: 12px; cursor: pointer; }
img.avatar.photo { object-fit: cover; padding: 0; border: 2px solid var(--person-color, var(--rf-accent)); box-sizing: border-box; }
`;

export const PANEL_STYLES = `
:host {
  display: block;
  height: 100vh;
  height: 100dvh;
  overflow: auto;
  background: var(--primary-background-color, #fafafa);
}
.rf.app { min-height: 100%; }
.bar {
  position: sticky; top: 0; z-index: 3; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 8px 16px; min-height: 56px;
  background: var(--app-header-background-color, var(--rf-card));
  color: var(--app-header-text-color, var(--rf-text));
  border-bottom: 1px solid var(--rf-line);
}
.bar h1 { margin: 0; font-size: 20px; font-weight: 500; flex: 1; white-space: nowrap; }
.tabs { display: flex; gap: 4px; padding: 0 12px; overflow-x: auto; background: var(--rf-card); border-bottom: 1px solid var(--rf-line); }
.tabs button {
  background: none; border: none; border-bottom: 3px solid transparent; color: var(--rf-muted);
  padding: 12px 14px; font: inherit; font-weight: 500; cursor: pointer; white-space: nowrap;
}
.tabs button.on { color: var(--rf-accent); border-bottom-color: var(--rf-accent); }
.people-bar { display: flex; gap: 8px; flex-wrap: wrap; padding: 12px 16px 0; }
.person-chip {
  display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px 4px 4px; border-radius: 20px;
  border: 1px solid var(--rf-line); background: var(--rf-card); color: var(--rf-text); font: inherit; cursor: pointer;
}
.person-chip.on { border-color: var(--person-color); background: color-mix(in srgb, var(--person-color) 14%, var(--rf-card)); font-weight: 600; }
.content { max-width: 1000px; margin: 0 auto; padding: 16px; }

.metric-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
.metric-tabs button { padding: 4px 12px; border-radius: 16px; border: 1px solid var(--rf-line); background: var(--rf-bg); color: var(--rf-text); font: inherit; cursor: pointer; }
.metric-tabs button.on { background: var(--rf-accent); border-color: var(--rf-accent); color: #fff; }

.tiles { margin-top: 10px; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
.tile {
  display: flex; flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; font: inherit;
  padding: 8px 12px; border: 1px solid var(--rf-line); border-radius: 10px; background: var(--rf-bg); color: var(--rf-text); cursor: pointer;
}
.tile:hover { border-color: var(--rf-accent); }
.tile .label { font-size: 12px; color: var(--rf-muted); }
.tile .number { font-size: 16px; font-weight: 600; }
.tile .number.none { font-size: 13px; font-weight: 400; color: var(--rf-muted); }
.tile .sub { font-size: 11px; color: var(--rf-muted); }
.field-label { display: flex; align-items: center; gap: 6px; }
button.info {
  width: 18px; height: 18px; padding: 0; border-radius: 50%; border: 1px solid var(--rf-muted); background: none;
  color: var(--rf-muted); font: italic 700 11px/16px serif; cursor: pointer; flex: none;
}
button.info:hover { color: var(--rf-accent); border-color: var(--rf-accent); }
.table-scroll { overflow-x: auto; }
table.sizes { border-collapse: collapse; min-width: 100%; }
table.sizes th, table.sizes td { padding: 6px 10px; border-bottom: 1px solid var(--rf-line); text-align: center; }
table.sizes thead th { font-weight: 600; font-size: 13px; vertical-align: bottom; }
table.sizes tbody th[scope="row"] { text-align: left; font-weight: 400; font-size: 13px; color: var(--rf-muted); position: sticky; left: 0; background: var(--rf-card); }
table.sizes tr.section th { text-align: left; font-size: 12px; font-weight: 600; color: var(--rf-accent); padding-top: 14px; border-bottom: 1px solid var(--rf-accent); }
table.sizes td.na { background: color-mix(in srgb, var(--rf-muted) 10%, transparent); }
.size-name { font-size: 12px; font-weight: 500; }
button.size-cell {
  min-width: 56px; padding: 4px 10px; white-space: nowrap; border-radius: 8px; border: 1px solid transparent; background: none;
  color: var(--rf-text); font: inherit; font-weight: 600; cursor: pointer;
}
button.size-cell.none { color: var(--rf-muted); font-weight: 400; }
button.size-cell:hover { border-color: var(--rf-accent); }
.missing { margin-top: 8px; }
table.entries { width: 100%; border-collapse: collapse; }
table.entries th { text-align: left; font-size: 12px; color: var(--rf-muted); font-weight: 500; padding: 6px 8px; border-bottom: 1px solid var(--rf-line); }
table.entries td { padding: 8px; border-bottom: 1px solid var(--rf-line); vertical-align: top; }
.entry-values { display: flex; flex-wrap: wrap; gap: 6px 14px; }
.entry-values span b { font-weight: 600; }


.people-list { display: flex; flex-direction: column; gap: 10px; }
.person-row { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid var(--rf-line); border-radius: 10px; background: var(--rf-card); }
.person-row .info { flex: 1; min-width: 0; }
.person-row .name { font-weight: 600; }

@media (max-width: 600px) {
  .help { flex-direction: column; align-items: flex-start; }
  .content { padding: 12px; }
  .bar { padding: 6px 8px; }
}
details.panel-card > summary { cursor: pointer; list-style: revert; }
.fab-host.hidden { visibility: hidden; }
.fab-host { position: sticky; bottom: 16px; display: flex; justify-content: flex-end; pointer-events: none; margin-top: 8px; z-index: 2; }
button.fab {
  pointer-events: auto; font: inherit; font-weight: 600; border: none; border-radius: 28px; padding: 14px 22px; cursor: pointer;
  background: var(--rf-accent); color: #fff; box-shadow: 0 4px 14px rgba(0,0,0,.3);
}
.print-frame { position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: 0; }

`;

export const CARD_STYLES = `
:host { display: block; }
ha-card { padding: 16px; }
.rf .card-title { font-size: 18px; font-weight: 500; margin: 0 0 8px; }
`;
