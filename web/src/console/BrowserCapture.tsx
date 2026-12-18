import './browser-capture.css';

export function BrowserCapture() {
  return (
    <details className="pp-tab-capture">
      <summary>Capture from a tab</summary>
      <a href="api/media/browser.zip" download>
        Get browser helper · ZIP
      </a>
      <p>
        Unzip, then open Chrome or Edge → Extensions → Developer mode → Load unpacked. Select the
        folder.
      </p>
      <p>On a page, press Alt+Shift+D. Copy selected links and paste in Downloads.</p>
      <p>
        To review requests, open DevTools → ProtoPeek → Start recording. Save the JSON and open it
        in Inspect for Desktop → Website.
      </p>
    </details>
  );
}
