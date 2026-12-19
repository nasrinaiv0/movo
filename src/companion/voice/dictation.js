import { registerPlugin } from '@capacitor/core';
import { nativePlatform } from '../../lib/platform';
import { MovoNative } from '../../lib/native';

const android = registerPlugin('MovoDictation');
export const privateUtterance = text => typeof text === 'string' && text.trim().length>0 && text.length<=300
  && !/[\p{Cc}<>\u202a-\u202e\u2066-\u2069]|\b(?:OTP|passcode|password|security code|verification code|pin code|CVV)\b/iu.test(text);

export function dictate(language, onText, onFail) {
  if (document.hidden) return null;
  const platform = nativePlatform();
  let active = true;
  let close = () => {};
  const end = (text) => {
    if (!active) return;
    active=false;
    clearTimeout(timer);
    try { close(); } catch { /* The recognizer might already have finished. */ }
    if (!document.hidden && privateUtterance(text)) onText(text.trim());
    else onFail();
  };
  const cancel = () => {
    if (!active) return;
    active=false;
    clearTimeout(timer);
    try { close(); } catch { /* Stopping is idempotent. */ }
  };
  const timer = setTimeout(()=>end(),32000);
  try {
    if (['android','ios'].includes(platform)) {
      const native = platform==='ios' ? MovoNative : android;
      close=()=>native.stopLocalSpeech().catch(()=>{});
      native.startLocalSpeech({language}).then(result=>end(result.text),()=>end());
    } else {
      const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
      if (!Recognition) {cancel();return null;}
      const listener=new Recognition();
      // A standard or prefixed recognizer may send audio off device by default.
      if (!('processLocally' in listener)) {cancel();return null;}
      listener.processLocally=true;
      if (listener.processLocally!==true) {cancel();return null;}
      listener.lang=language;
      listener.continuous=false;
      listener.interimResults=false;
      listener.maxAlternatives=1;
      listener.onresult=event=>end(event.results?.[0]?.isFinal?event.results[0][0]?.transcript:'');
      listener.onerror=listener.onend=()=>end();
      close=()=>{
        listener.onresult=listener.onerror=listener.onend=null;
        listener.abort();
      };
      listener.start();
    }
  } catch {cancel();return null;}
  return {cancel};
}
