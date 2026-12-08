# Instala la BD cafeteria_tec2 (esquema + rutinas + vistas + roles) y el seed.
# Pide la contraseña de root una sola vez.
#   powershell -ExecutionPolicy Bypass -File database\instalar.ps1
#   powershell -ExecutionPolicy Bypass -File database\instalar.ps1 -Usuario root -Mysql "C:\xampp\mysql\bin\mysql.exe"
param(
  [string]$Usuario = "root",
  [string]$Mysql = ""
)

if (-not $Mysql) {
  $comando = Get-Command mysql -ErrorAction SilentlyContinue
  $Mysql = if ($comando) { $comando.Source } else { "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" }
}
if (-not (Test-Path $Mysql)) { Write-Error "No se encontró mysql.exe. Usa -Mysql 'ruta\mysql.exe'"; exit 1 }

$carpeta = (Split-Path -Parent $MyInvocation.MyCommand.Path) -replace '\\', '/'
Write-Host "Instalando cafeteria_tec2 con $Mysql como $Usuario ..."
& $Mysql -u $Usuario -p --default-character-set=utf8mb4 -e "source $carpeta/cafeteria_tec2.sql; source $carpeta/seed.sql;"
if ($LASTEXITCODE -eq 0) { Write-Host "Listo. Ahora: cd backend; npm install; npm start" -ForegroundColor Green }
else { Write-Host "La instalación falló (código $LASTEXITCODE)." -ForegroundColor Red }
exit $LASTEXITCODE
