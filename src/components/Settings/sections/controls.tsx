import { Show } from 'solid-js';
import type { JSX } from '@solidjs/web';

/** On/off row: title, optional description and a switch. */
export const ToggleRow = (props: {
  title: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  style?: JSX.CSSProperties;
  onChange: (checked: boolean) => void;
}) => (
  <div class="settings-item toggle" style={props.style}>
    <div class="settings-item-label">
      <div class="settings-item-title">{props.title}</div>
      <Show when={props.description}>
        <div class="settings-item-description">{props.description}</div>
      </Show>
    </div>
    <label class="toggle-switch">
      <input type="checkbox" checked={props.checked} disabled={props.disabled} onChange={(e) => props.onChange(e.currentTarget.checked)} />
      <span class="toggle-slider"></span>
    </label>
  </div>
);

/** One radio card of a compact choice list (density, text size). */
export const CompactChoice = (props: {
  name: string;
  value: string;
  current: string;
  label: string;
  fontSize: string;
  onSelect: () => void;
}) => (
  <label class={`stt-provider-option ${props.current === props.value ? 'active' : ''}`} style={{ 'padding': '8px 12px' }}>
    <input type="radio" name={props.name} value={props.value} checked={props.current === props.value} onChange={() => props.onSelect()} />
    <div class="stt-provider-info">
      <div class="stt-provider-name" style={{ 'font-size': props.fontSize }}>{props.label}</div>
    </div>
  </label>
);

/** Disabled-looking rows keep their place but fade out. */
export const fade = (on: boolean): JSX.CSSProperties => ({ 'opacity': on ? '1' : '0.4' });
