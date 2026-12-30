#!/bin/sh
# Builds the plugin. NAT holds godot-cpp (cpp/, built for each platform with scons) and jsc-android (jsc/, unzipped); NDK is the Android NDK.
set -e; cd "$(dirname "$0")"; A=../addon; mkdir -p $A/linux $A/arm64; I="-I$NAT/cpp/include -I$NAT/cpp/gen/include -I$NAT/cpp/gdextension"; F="-std=c++17 -O2 -fPIC -fvisibility=hidden -shared -DNDEBUG"
H=/usr/include/webkitgtk-4.1; T=$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin; mkdir -p $NAT/h; rm -rf $NAT/h/JavaScriptCore; cp -r $H/JavaScriptCore $NAT/h/ # the same C interface everywhere
g++ $F src/js.cpp $I -I$NAT/h $NAT/cpp/bin/libgodot-cpp.linux.template_release.x86_64.a -ljavascriptcoregtk-4.1 -static-libgcc -o $A/linux/libjs.so &
$T/aarch64-linux-android24-clang++ $F src/js.cpp $I -I$NAT/h $NAT/cpp/bin/libgodot-cpp.android.template_release.arm64.a -L$NAT/jsc/prefab/modules/jsc/libs/android.arm64-v8a -ljsc -llog -static-libstdc++ -Wl,-z,max-page-size=16384 -Wl,--exclude-libs,ALL -Wl,-s -o $A/arm64/libjs.so &
wait; cp $NAT/jsc/prefab/modules/jsc/libs/android.arm64-v8a/libjsc.so $A/arm64/; ls -la $A/*
