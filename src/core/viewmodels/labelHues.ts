// Label hues, ported from Dreda's viewmodels/projects.ts without the
// project and task parts. Each hue reads its --label-<hue>-* variables.

export const LABEL_HUES = ['purple', 'blue', 'teal', 'green', 'lime', 'amber', 'orange', 'rose', 'grey'] as const;
export type LabelHue = (typeof LABEL_HUES)[number];

/** The app variables of one label hue. */
export function hueVars(hue: LabelHue): { bg: string; fg: string; border: string; solid: string } {
  return {
    bg: `var(--label-${hue}-bg)`,
    fg: `var(--label-${hue}-fg)`,
    border: `var(--label-${hue}-border)`,
    solid: `var(--label-${hue}-solid)`,
  };
}
