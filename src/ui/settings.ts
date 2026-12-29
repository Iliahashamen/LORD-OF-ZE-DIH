import { t, type MsgKey } from '../i18n';
import type { Settings } from '../save/storage';
import { backdrop } from './scenes';

export function settingsHtml(settings: Settings): string {
  return `<div class="screen">${backdrop('settings')}<div class="modal panel wide">
    <div class="panel-head">${t('settings.title')}</div>
    ${slider('master', settings.master)}
    ${slider('music', settings.music)}
    ${slider('sfx', settings.sfx)}
    ${slider('brightness', settings.brightness)}
    <div class="row"><span>${t('settings.mute')}</span><input data-set="mute" type="checkbox" ${settings.mute ? 'checked' : ''}/></div>
    <div class="row"><span>${t('settings.quality')}</span><span class="seg">
      <button class="${settings.quality === 'low' ? 'on' : ''}" data-q="low">${t('settings.quality.low')}</button>
      <button class="${settings.quality === 'medium' ? 'on' : ''}" data-q="medium">${t('settings.quality.medium')}</button>
      <button class="${settings.quality === 'high' ? 'on' : ''}" data-q="high">${t('settings.quality.high')}</button>
    </span></div>
    <p class="help">${t('quality.note')}</p>
    <div class="row"><span>${t('settings.language')}</span><span class="seg">
      <button class="${settings.lang === 'en' ? 'on' : ''}" data-lang="en">${t('settings.lang.en')}</button>
      <button class="${settings.lang === 'ru' ? 'on' : ''}" data-lang="ru">${t('settings.lang.ru')}</button>
    </span></div>
    <p class="help">${t('settings.saveHelp')}</p>
    <div class="actions">
      <button data-act="export">${t('settings.export')}</button>
      <button data-act="import">${t('settings.import')}</button>
      <button class="ghost" data-act="close-settings">${t('menu.back')}</button>
    </div>
    <p class="help">${t('hud.controls')}</p>
    <p class="help">${t('settings.controlsBody')}</p>
  </div></div>`;
}

function slider(key: 'master' | 'music' | 'sfx' | 'brightness', value: number): string {
  const label = key === 'brightness' ? t('settings.brightness') : t(`settings.${key}` as MsgKey);
  const min = key === 'brightness' ? 0.4 : 0;
  const max = key === 'brightness' ? 1.4 : 1;
  return `<div class="row"><span>${label}</span><input data-set="${key}" type="range" min="${min}" max="${max}" step="0.01" value="${value}"/></div>`;
}
