/**
 * Runs before the first paint (see layout): only in the installed app, and only when it has just been opened.
 * The clinic's name and logo were kept on this phone by rememberClinic; CSS reads them from the two variables.
 */
export const SPLASH_SCRIPT = `try{if((matchMedia("(display-mode: standalone)").matches||navigator.standalone===true)&&!sessionStorage.getItem("splashed")){var r=document.documentElement,b=JSON.parse(localStorage.getItem("ct_brand")||"null");r.classList.add("splashing");if(b){r.classList.add("own");if(!b.logo)r.classList.add("nologo");r.style.setProperty("--splash-name",JSON.stringify(b.name));if(b.logo)r.style.setProperty("--splash-logo",'url("'+b.logo+'")')}}}catch(e){}`;
