// Latitude used until the visitor shares their location (the middle of the contiguous US).
export const DEFAULT_LATITUDE = 39.8283

/**
 * Longitude implied by the visitor's UTC offset (15 degrees per hour), so the sun
 * is up during their daytime wherever they are.
 */
export function longitudeFromTimezone(date = new Date()): number {
  return -date.getTimezoneOffset() / 4
}

/**
 * Runs in <head> before first paint so night visitors don't see a flash of the
 * light theme. It approximates solar altitude; ThemeProvider takes over with the
 * exact value once React hydrates.
 */
export const themeInitScript = `(function(){try{
var m=null;try{m=localStorage.getItem("themeMode")}catch(e){}
var d=new Date(),h=m==="day"?12:m==="night"?0:d.getHours()+d.getMinutes()/60,r=Math.PI/180;
var n=(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(d.getFullYear(),0,0))/864e5;
var decl=-23.44*Math.cos(2*Math.PI*(n+10)/365)*r,lat=${DEFAULT_LATITUDE}*r;
var s=Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(15*(h-12)*r);
document.documentElement.classList.toggle("dark",s<0);
}catch(e){}})()`
