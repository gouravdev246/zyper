import { getInstalledApps , launchApp , launchmultipleApp  , closemultipleapp , closeApp,  CurrentRunningApps } from "./src/tools/appTools.ts";
let openApp = ["SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify" , "Microsoft.Office.WINWORD.EXE.15" , "Microsoft.Office.POWERPNT.EXE.15" , "Microsoft.VisualStudioCode"]
let closeapp = ["POWERPNT" , "Spotify" , "Code" , "WINWORD" , "msedge"]
closemultipleapp(closeapp, []).then((apps) => {
    // for(let i = 0 ; i < 10 ; i++){
    //     launchApp(apps[i].AppID)

    // }
    console.log(apps)
})
.catch((error) => {
        console.error('Error:', error);
});



