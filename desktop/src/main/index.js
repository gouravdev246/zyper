import {app, BrowserWindow} from 'electron'
const createWindow = () => {
  const win = new BrowserWindow({
    width: 800,
    height: 600
  })

  win.loadFile(app.getAppPath()+'/dist-react/index.html')
}

app.whenReady().then(() => {
  createWindow()
})