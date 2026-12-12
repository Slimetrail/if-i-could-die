import bpy, addon_utils, sys, os, inspect
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True)
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.assetservice import AssetService
print('HS', [m for m in dir(HumanService) if not m.startswith('_')])
try:
    print('HAIR', AssetService.list_mhclo_assets('hair'))
except Exception as e: print('ERR',e)
try:
    print('BEARD', AssetService.list_mhclo_assets('beard'))
except Exception as e: print('ERRb',e)
print(inspect.signature(HumanService.add_mhclo_asset))
