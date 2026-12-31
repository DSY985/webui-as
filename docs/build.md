# Build Guide

This project is built with DevEco Studio's hvigor toolchain.

## Normal build

Run the exact command below from the repository root:

```powershell
"C:\Program Files\Huawei\DevEco Studio\tools\node\node.exe" "C:\Program Files\Huawei\DevEco Studio\tools\hvigor\bin\hvigorw.js" clean --mode module -p product=default assembleHap --analyze=normal --parallel --incremental --daemon
```

Expected result:
- `BUILD SUCCESSFUL`
- The generated HAP is placed under `entry/build/default/outputs/default/`

## Force repair flow

Use this flow when hvigor gets stuck, cached state looks wrong, or the build behaves differently from a known-good project.

1. Stop the hvigor daemon:

```powershell
"C:\Program Files\Huawei\DevEco Studio\tools\node\node.exe" "C:\Program Files\Huawei\DevEco Studio\tools\hvigor\bin\hvigorw.js" --stop-daemon
```

2. Clear the user hvigor cache:

```powershell
Remove-Item -LiteralPath "$HOME\.hvigor" -Recurse -Force
```

If Windows reports that the directory is still in use, wait for the lock to release and run the command again.

3. Remove ignored build artifacts from the repository:

```powershell
git clean -fdX
```

This removes generated folders such as `.hvigor/`, `entry/build/`, `oh_modules/`, and IDE cache files that are ignored by git.

4. Re-run the normal build command:

```powershell
"C:\Program Files\Huawei\DevEco Studio\tools\node\node.exe" "C:\Program Files\Huawei\DevEco Studio\tools\hvigor\bin\hvigorw.js" clean --mode module -p product=default assembleHap --analyze=normal --parallel --incremental --daemon
```

## Notes

- Do not manually override environment variables unless a build failure explicitly points to one.
- If the build succeeds in a sibling project but fails here, compare the repository-level config files first:
  - `build-profile.json5`
  - `AppScope/app.json5`
  - `.idea/.deveco/project.cache.json`
  - `local.properties` if present
