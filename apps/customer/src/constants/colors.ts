/**
 * Bamanus Shop — Design System Colors
 * Primary brand colors are derived from config/client.config.json.
 */

import { brandColors } from "@/config/client";

function mixWith(hex: string, target: string, weight: number): string {
  const channels = (value: string) =>
    [1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16));
  const [r1, g1, b1] = channels(hex);
  const [r2, g2, b2] = channels(target);
  const mix = (a: number, b: number) =>
    Math.round(a + (b - a) * weight)
      .toString(16)
      .padStart(2, "0");
  return `#${mix(r1, r2)}${mix(g1, g2)}${mix(b1, b2)}`;
}

const brandPrimary = brandColors.primary;
const brandPrimaryLight = mixWith(brandPrimary, "#FFFFFF", 0.2);
const brandPrimaryDark = mixWith(brandPrimary, "#000000", 0.25);
const brandPrimaryBackground = mixWith(brandPrimary, "#FFFFFF", 0.92);
const brandPrimaryDisabled = mixWith(brandPrimary, "#FFFFFF", 0.55);

export const Colors = {
  // Primary brand colors
  primary: brandPrimary,
  primaryLight: brandPrimaryLight,
  primaryDark: brandPrimaryDark,
  primaryBackground: brandPrimaryBackground,
  primaryOn: "#FFFFFF",

  // Neutral colors
  background: "#FFFFFF",
  backgroundSecondary: "#FAFAFA",
  backgroundTertiary: "#F5F5F5",

  // Text colors
  textPrimary: "#1A1A1A",
  textSecondary: "#6B6B6B",
  textTertiary: "#9E9E9E",
  textOnPrimary: "#FFFFFF",
  textOnBackground: "#1A1A1A",

  // Border & Dividers
  border: "#E5E5E5",
  borderLight: "#F0F0F0",
  divider: "#E5E5E5",

  // Status colors
  success: "#16A34A",
  successLight: "#DCFCE7",
  error: "#DC2626",
  errorLight: "#FEF2F2",
  warning: "#D97706",
  warningLight: "#FFFBEB",
  info: "#2563EB",
  infoLight: "#DBEAFE",

  // Category colors
  categoryFood: "#F97316",
  categoryElectronics: "#3B82F6",
  categoryFashion: "#EC4899",
  categoryHome: "#06B6D4",

  // Overlay & Shadows
  overlay: "rgba(0, 0, 0, 0.5)",
  shadow: "rgba(0, 0, 0, 0.1)",
  shadowDark: "rgba(0, 0, 0, 0.15)",

  // Tab bar
  tabActive: brandPrimary,
  tabInactive: "#9E9E9E",
  tabBackground: "#FFFFFF",

  // Input states
  inputBackground: "#FFFFFF",
  inputBorder: "#E5E5E5",
  inputBorderFocus: brandPrimary,
  inputPlaceholder: "#9E9E9E",
  inputError: "#DC2626",
  inputErrorBorder: "#FCA5A5",

  // Button states
  buttonPrimary: brandPrimary,
  buttonPrimaryPressed: brandPrimaryDark,
  buttonPrimaryDisabled: brandPrimaryDisabled,
  buttonSecondary: "#FFFFFF",
  buttonSecondaryBorder: brandPrimary,
  buttonSecondaryText: brandPrimary,
  buttonTextOnPrimary: "#FFFFFF",
  buttonTextOnSecondary: brandPrimary,

  // Card
  cardBackground: "#FFFFFF",
  cardBorder: "#E5E5E5",
  cardShadow: "rgba(0, 0, 0, 0.05)",

  // Badge
  badgePrimary: brandPrimary,
  badgeSuccess: "#16A34A",
  badgeWarning: "#D97706",
  badgeInfo: "#2563EB",
  badgeOnPrimary: "#FFFFFF",
} as const;

export type ColorKey = keyof typeof Colors;

// Semantic color mappings for easy theming
export const SemanticColors = {
  // Backgrounds
  screenBackground: Colors.background,
  cardBackground: Colors.cardBackground,
  modalBackground: Colors.background,
  headerBackground: Colors.background,
  inputBackground: Colors.inputBackground,
  backgroundSecondary: Colors.backgroundSecondary,
  backgroundTertiary: Colors.backgroundTertiary,
  primaryBackground: Colors.primaryBackground,

  // Text
  textPrimary: Colors.textPrimary,
  textSecondary: Colors.textSecondary,
  textTertiary: Colors.textTertiary,
  textPlaceholder: Colors.inputPlaceholder,
  textError: Colors.inputError,
  textOnPrimary: Colors.textOnPrimary,

  // Interactive
  primaryAction: Colors.buttonPrimary,
  primaryActionPressed: Colors.buttonPrimaryPressed,
  primaryActionDisabled: Colors.buttonPrimaryDisabled,
  secondaryAction: Colors.buttonSecondary,
  secondaryActionBorder: Colors.buttonSecondaryBorder,
  secondaryActionText: Colors.buttonSecondaryText,
  buttonTextOnPrimary: Colors.buttonTextOnPrimary,
  buttonTextOnSecondary: Colors.buttonTextOnSecondary,

  // Borders
  borderDefault: Colors.border,
  borderFocus: Colors.inputBorderFocus,
  borderError: Colors.inputErrorBorder,
  cardBorder: Colors.cardBorder,

  // Status
  success: Colors.success,
  successBackground: Colors.successLight,
  error: Colors.error,
  errorBackground: Colors.errorLight,
  warning: Colors.warning,
  warningBackground: Colors.warningLight,
  info: Colors.info,
  infoBackground: Colors.infoLight,

  // Navigation
  tabActive: Colors.tabActive,
  tabInactive: Colors.tabInactive,
  tabBackground: Colors.tabBackground,
} as const;
