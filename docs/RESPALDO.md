# Respaldo de la base

La base real (`data\salon.db`) se copia sola todos los días a otro disco interno
(**D:**), así una falla del disco del sistema (C:) no se lleva los respaldos.

## Cómo funciona

| | |
|---|---|
| Origen | `C:\Users\danie\Documents\Salon\salonpro\data\salon.db` |
| Destino | **`D:\SalonPro-Backups\`** |
| Frecuencia | Todos los días a las **21:00** (tarea de Windows “SalonPro Backup”) |
| Extra | Una copia cada vez que arranca el servidor |
| Se conservan | Las últimas **14** copias (dos semanas) |
| Nombre | `salon-2026-12-01_2100.db` |
| Registro | `D:\SalonPro-Backups\backup.log` |

La copia se hace con `VACUUM INTO` (consistente, con la app prendida) y después
se **verifica** abriéndola y contando clientes. Si no pasa la verificación, no se
guarda y queda el error en el log.

## Restaurar una copia

1. Cortar la app (`Ctrl + C` en la consola del servidor).
2. Renombrar la base actual, como red de seguridad:
   ```powershell
   Rename-Item "C:\Users\danie\Documents\Salon\salonpro\data\salon.db" "salon.db.rota"
   ```
3. Copiar la copia elegida:
   ```powershell
   Copy-Item "D:\SalonPro-Backups\salon-2026-12-01_2100.db" "C:\Users\danie\Documents\Salon\salonpro\data\salon.db"
   ```
4. Borrar restos de la base vieja (si existen):
   ```powershell
   Remove-Item "C:\Users\danie\Documents\Salon\salonpro\data\salon.db-wal","C:\Users\danie\Documents\Salon\salonpro\data\salon.db-shm" -ErrorAction SilentlyContinue
   ```
5. Arrancar el servidor y verificar que los datos estén.

## Cambiar la hora o el destino

- Hora: Programador de tareas → tarea **“SalonPro Backup”** → Propiedades → Desencadenadores.
- Destino: editar el argumento de la tarea, o correr a mano:
  ```powershell
  .\scripts\backup-base.ps1 -Destino "E:\OtroLugar" -Conservar 30
  ```

## Limitaciones

- La tarea corre **con el usuario conectado** (“Solo interactivo”). Si la PC queda
  en la pantalla de inicio de sesión, ese día no se ejecuta; al arrancar el
  servidor se hace otra copia.
- D: es un disco interno: cubre la falla de C:, pero **no** robo, incendio ni
  ransomware. Para eso conviene una copia periódica a OneDrive/Google Drive o a
  un disco externo que se guarde aparte.
