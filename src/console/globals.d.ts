// The page reads fields, boxes and details by their id: what they carry beyond a plain element is allowed on all of them.
interface HTMLElement {
  value: any;
  open: any;
}

/** How the image of a run was set (src/shared/image-size.ts, put in the script by the build). */
declare function readSize(run?: any, ref?: any, screen?: any): any;

/** The QR code generator kept in app/vendor/qrcode.js (MIT). */
declare var qrcode: any;
