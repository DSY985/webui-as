# Deployment Guide

Generic deployment workflow for HarmonyOS applications built with hvigor.

## Prerequisites

- Node.js (bundled with DevEco Studio or system-installed)
- hvigor (bundled with DevEco Studio)
- HDC (HarmonyOS Device Connector) for device deployment
- USB debugging enabled on target device

## Build Command

From project root:

```powershell
# Build default product
& "DEVECO_STUDIO\node\node.exe" "DEVECO_STUDIO\hvigor\bin\hvigorw.js" assembleHap -p product=default

# Build specific product
& "DEVECO_STUDIO\node\node.exe" "DEVECO_STUDIO\hvigor\bin\hvigorw.js" assembleHap -p product=template
```

Where `DEVECO_STUDIO` is typically:
- Windows: `C:\Program Files\Huawei\DevEco Studio\tools`

## Output Location

HAP files are placed at:
```
{module}/build/{product}/outputs/default/{module}-{product}-signed.hap
```

Example:
```
entry/build/default/outputs/default/entry-default-signed.hap
```

## Device Deployment

### 1. Connect Device

Ensure device is connected via USB with debugging enabled:

```bash
hdc list targets
```

### 2. Push HAP to Device

```bash
hdc file send /path/to/app-signed.hap /data/local/tmp/app-signed.hap
```

### 3. Install HAP

```bash
hdc shell "bm install -p /data/local/tmp/app-signed.hap"
```

### 4. Launch Application

Find bundle name in `AppScope/app.json5` (e.g., `com.atomicservice.XXX`):

```bash
hdc shell "aa start -d DEVICE_ID -a EntryAbility -b BUNDLE_NAME"
```

Use `hdc shell "bm dump -a"` to list all installed applications.

## Build Clean

If build behaves unexpectedly:

```powershell
# Stop hvigor daemon
& "DEVECO_STUDIO\node\node.exe" "DEVECO_STUDIO\hvigor\bin\hvigorw.js" --stop-daemon

# Clear hvigor cache
Remove-Item -LiteralPath "$HOME\.hvigor" -Recurse -Force

# Clean build artifacts
git clean -fdX

# Rebuild
& "DEVECO_STUDIO\node\node.exe" "DEVECO_STUDIO\hvigor\bin\hvigorw.js" assembleHap -p product=default
```

## CI/CD Usage

In CI environments, use absolute paths:

```bash
NODE_PATH="C:/Program Files/Huawei/DevEco Studio/tools/node"
HVIGOR_PATH="C:/Program Files/Huawei/DevEco Studio/tools/hvigor/bin/hvigorw.js"

"$NODE_PATH/node.exe" "$HVIGOR_PATH" assembleHap -p product=default
```

Or set environment variables:

```powershell
$env:HVIGOR_USER_HOME = "D:/hvigor-cache"
& "$HVIGOR_PATH" assembleHap -p product=default
```

## Troubleshooting

| Issue | Solution |
|-------|----------|
| `hvigorw not found` | Use full path to hvigorw.js via node |
| Device not detected | Check USB drivers, enable debug mode |
| Install fails | Uninstall previous version: `hdc shell "bm uninstall BUNDLE_NAME"` |
| Launch fails | Verify bundle name matches installed app |
| Build cached | Clean build with `--clean` or delete `build/` folder |