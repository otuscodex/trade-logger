; Instalador de «Trade Logger Beta».
;
; Hasta la 0.1.23 la Beta se instalaba en la misma carpeta que la app normal
; (%LOCALAPPDATA%\Programs\trade-logger), porque esa carpeta sale del campo «name» de
; package.json y era igual en las dos. Al actualizarse, la Beta desinstalaba su versión anterior
; borrando esa carpeta entera, y con ella la app normal.
;
; Desde la 0.1.24 la Beta usa su propia carpeta (trade-logger-beta). El instalador lee de su clave
; de registro dónde está instalada la versión anterior, así que una Beta antigua seguiría en la
; carpeta compartida. Esta macro corrige esa ruta antes de que el instalador la use: así la
; desinstalación de la Beta antigua apunta a la carpeta nueva (vacía) y no toca la de la app normal.
!macro preInit
  !ifndef BUILD_UNINSTALLER
    ReadRegStr $R0 HKCU "Software\${APP_GUID}" InstallLocation
    StrCpy $R1 $R0 "" -13
    ${if} $R1 == "\trade-logger"
      StrCpy $R2 $R0 -13
      WriteRegStr HKCU "Software\${APP_GUID}" InstallLocation "$R2\trade-logger-beta"
    ${endif}
  !endif
!macroend
