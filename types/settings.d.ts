// Globals published by core/js/settings.js. Owned by that module.
interface PegaSettingsApi {
  show(): void;
  hide(): void;
}
interface Window {
  PegaSettings: PegaSettingsApi;
}
