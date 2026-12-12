import { useEffect, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { useLocation, useNavigate } from 'react-router';
import { closeTopSheet } from '../components';
import { useTabNav } from './TabNav';
import { androidBackAction } from './backRules';

/**
 * Android の端末の戻るボタン（アプリのときだけ）。決まりは androidBackAction。
 * これを置くと、WebView の「履歴を1つ戻る・最後はアプリを終える」の動きの代わりに、この決まりで動く。
 */
export function AndroidBack() {
  const location = useLocation();
  const navigate = useNavigate();
  const nav = useTabNav();
  const latest = useRef({ pathname: location.pathname, nav, navigate });
  latest.current = { pathname: location.pathname, nav, navigate };

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    let removed = false;
    const handle = App.addListener('backButton', () => {
      const { pathname, nav: tabNav, navigate: go } = latest.current;
      const sheetOpen = closeTopSheet();
      if (sheetOpen) return;
      const action = androidBackAction({ sheetOpen: false, pathname });
      if (action === 'back') {
        if (tabNav) tabNav.back();
        else go(-1);
      } else if (action === 'home') {
        tabNav?.markTabSwitch();
        go(tabNav?.lastOf('home') ?? '/');
      } else if (action === 'minimize') {
        void App.minimizeApp();
      }
    });
    return () => {
      if (removed) return;
      removed = true;
      void handle.then((h) => h.remove());
    };
  }, []);
  return null;
}
