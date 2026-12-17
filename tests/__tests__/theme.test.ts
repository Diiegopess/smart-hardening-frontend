/// <reference types="node" />
// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import loadConfig from 'tailwindcss/loadConfig';
import { describe, expect, it } from 'vitest';

const config = loadConfig(fileURLToPath(new URL('../../tailwind.config.js', import.meta.url)));

describe('SmartHardening theme', () => {
  it('define los colores y las familias tipograficas de la guia', () => {
    expect(config.theme?.extend?.colors).toEqual({
      brand: {
        DEFAULT: 'rgb(var(--color-brand) / <alpha-value>)',
        hover: 'rgb(var(--color-brand-hover) / <alpha-value>)',
      },
      accent: 'rgb(var(--color-accent) / <alpha-value>)',
      foreground: 'rgb(var(--color-foreground) / <alpha-value>)',
      secondary: 'rgb(var(--color-secondary) / <alpha-value>)',
      canvas: 'rgb(var(--color-canvas) / <alpha-value>)',
      surface: 'rgb(var(--color-surface) / <alpha-value>)',
      ui: 'rgb(var(--color-ui) / <alpha-value>)',
      muted: 'rgb(var(--color-muted) / <alpha-value>)',
      code: 'rgb(var(--color-code) / <alpha-value>)',
    });
    expect(config.darkMode).toBe('class');
    expect(config.theme?.extend?.fontFamily).toMatchObject({
      sans: expect.arrayContaining(['Manrope']),
      mono: expect.arrayContaining(['Fira Code']),
    });
  });

  it('genera estilos reales para hover, ruta activa, codigo y fuentes', async () => {
    const source = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');
    const result = await postcss([tailwindcss({
      ...config,
      content: [{ raw: 'record-card-table record-card-scroll record-card-actions navbar-link bg-code font-mono hover:bg-brand-hover aria-[current=page]:text-brand' }],
    })]).process(source, { from: undefined });
    const declarations = (selector: string) => {
      const values: Record<string, string> = {};
      result.root.walkRules(selector, (rule) => {
        rule.walkDecls((declaration) => {
          values[declaration.prop] = declaration.value;
        });
      });
      return values;
    };
    const hover = declarations('.navbar-link:hover');
    expect(hover['background-image']).toBeUndefined();
    expect(hover['text-shadow']).toBe('0.4px 0 currentColor, -0.4px 0 currentColor');
    expect(declarations(".navbar-link[aria-current='page']")['background-image']).toBeUndefined();
    expect(declarations('body')['font-family']).toContain('Manrope');
    expect(declarations('.font-mono')['font-family']).toContain('Fira Code');
    expect(declarations('.bg-code')['background-color']).toContain('var(--color-code)');
    expect(declarations('.hover\\:bg-brand-hover:hover')['background-color']).toContain('var(--color-brand-hover)');
    const activeColors: string[] = [];
    result.root.walkRules((rule) => {
      if (rule.selector.endsWith('[aria-current="page"]')) {
        rule.walkDecls('color', (declaration) => {
          activeColors.push(declaration.value);
        });
      }
    });
    expect(activeColors).toHaveLength(1);
    expect(activeColors[0]).toContain('var(--color-brand)');
    expect(declarations('.record-card-table')['border-spacing']).toBe('0 12px');
    for (const selector of ['.record-card-table th:first-child', '.record-card-table th:last-child']) {
      expect(Object.keys(declarations(selector)).some((property) => property.endsWith('radius'))).toBe(false);
    }
    expect(declarations('.record-card-table')['table-layout']).toBe('fixed');
    expect(declarations('.record-card-table .record-card-actions')['flex-wrap']).toBe('wrap');
    expect(declarations('.record-card-table td button > span')['min-width']).toBe('0px');
    let mobileLabels = false;
    result.root.walkAtRules('media', (media) => {
      if (media.params !== '(max-width: 767px)') return;
      media.walkRules('.record-card-table tbody td::before', (rule) => {
        rule.walkDecls('content', (decl) => { mobileLabels = decl.value === 'attr(data-label)'; });
      });
    });
    expect(mobileLabels).toBe(true);
    expect(declarations('.record-card-scroll')['overflow-x']).toBe('auto');
    expect(declarations('.record-card-table tbody td:first-child::before')['border-top-width']).toBe('3px');
    expect(declarations('.record-card-table tbody td:last-child::after')['border-bottom-width']).toBe('3px');
  });

  it('mantiene contraste AA en los tokens de ambos temas', () => {
    const source = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');
    const stylesheet = postcss.parse(source);
    const themeTokens = (selector: string) => {
      const tokens: Record<string, number[]> = {};
      stylesheet.walkRules(selector, (rule) => {
        rule.walkDecls(/^--color-/, (declaration) => {
          tokens[declaration.prop.replace('--color-', '')] = declaration.value
            .split(/\s+/)
            .map(Number);
        });
      });
      return tokens;
    };
    const luminance = ([red, green, blue]: number[]) => {
      const channels = [red, green, blue].map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      const [r, g, b] = channels;
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (foreground: number[], background: number[]) => {
      const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
      return (values[0] + 0.05) / (values[1] + 0.05);
    };

    for (const selector of [':root', ':root.dark']) {
      const colors = themeTokens(selector);
      expect(contrast(colors.brand, colors.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.brand, colors.canvas)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.foreground, colors.canvas)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.secondary, colors.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.secondary, colors.muted)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
