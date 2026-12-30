// A JavaScript engine for Godot, so that the rules and the room-builders of Fair Copy run here exactly as they are.
#include <godot_cpp/classes/ref_counted.hpp>
#include <godot_cpp/core/class_db.hpp>
#include <godot_cpp/core/defs.hpp>
#include <godot_cpp/godot.hpp>
#include <godot_cpp/variant/utility_functions.hpp>
#include <JavaScriptCore/JavaScript.h>
#include <cmath>
#include <cstring>
#include <vector>
using namespace godot;

class Js : public RefCounted {
	GDCLASS(Js, RefCounted);
	JSGlobalContextRef cx = nullptr; Callable host;
	static String str(JSContextRef c, JSValueRef v) { JSStringRef s = JSValueToStringCopy(c, v, nullptr); if (!s) return "?"; size_t n = JSStringGetMaximumUTF8CStringSize(s); std::vector<char> b(n); JSStringGetUTF8CString(s, b.data(), n); JSStringRelease(s); return String::utf8(b.data()); }
	static JSValueRef jstr(JSContextRef c, const String &s) { CharString u = s.utf8(); JSStringRef j = JSStringCreateWithUTF8CString(u.get_data()); JSValueRef v = JSValueMakeString(c, j); JSStringRelease(j); return v; }
	static JSValueRef prop(JSContextRef c, JSObjectRef o, const char *k) { JSStringRef s = JSStringCreateWithUTF8CString(k); JSValueRef v = JSObjectGetProperty(c, o, s, nullptr); JSStringRelease(s); return v; }
	void fail(JSValueRef e) { String t = str(cx, e); if (JSValueIsObject(cx, e)) t += "\n" + str(cx, prop(cx, (JSObjectRef)e, "stack")); UtilityFunctions::push_error("js: " + t); printf("JS ERROR %s\n", t.utf8().get_data()); }
	template <class A, class T> static Variant packed(void *p, size_t n) { A a; a.resize(n); if (n) memcpy(a.ptrw(), p, n * sizeof(T)); return a; }
	static Variant in(JSContextRef c, JSValueRef v) {
		switch (JSValueGetType(c, v)) {
			case kJSTypeBoolean: return JSValueToBoolean(c, v);
			case kJSTypeNumber: return JSValueToNumber(c, v, nullptr);
			case kJSTypeString: return str(c, v);
			case kJSTypeObject: {
				JSObjectRef o = (JSObjectRef)v; JSTypedArrayType t = JSValueGetTypedArrayType(c, v, nullptr);
				if (t != kJSTypedArrayTypeNone && t != kJSTypedArrayTypeArrayBuffer) {
					char *p = (char *)JSObjectGetTypedArrayBytesPtr(c, o, nullptr) ; size_t n = JSObjectGetTypedArrayLength(c, o, nullptr);
					// the pointer is to the start of the buffer, not of the view
					p += JSObjectGetTypedArrayByteOffset(c, o, nullptr);
					if (t == kJSTypedArrayTypeFloat32Array) return packed<PackedFloat32Array, float>(p, n);
					if (t == kJSTypedArrayTypeInt32Array) return packed<PackedInt32Array, int32_t>(p, n);
					if (t == kJSTypedArrayTypeUint8Array) return packed<PackedByteArray, uint8_t>(p, n);
					return Variant();
				}
				if (JSValueIsArray(c, v)) { int n = (int)JSValueToNumber(c, prop(c, o, "length"), nullptr); Array a; a.resize(n); for (int i = 0; i < n; i++) a[i] = in(c, JSObjectGetPropertyAtIndex(c, o, i, nullptr)); return a; }
				return Variant();
			}
			default: return Variant();
		}
	}
	static JSValueRef out(JSContextRef c, const Variant &v) {
		switch (v.get_type()) {
			case Variant::BOOL: return JSValueMakeBoolean(c, (bool)v);
			case Variant::INT: case Variant::FLOAT: return JSValueMakeNumber(c, (double)v);
			case Variant::STRING: case Variant::STRING_NAME: return jstr(c, v);
			case Variant::ARRAY: { Array a = v; std::vector<JSValueRef> q; for (int i = 0; i < a.size(); i++) q.push_back(out(c, a[i])); return JSObjectMakeArray(c, q.size(), q.data(), nullptr); }
			default: return JSValueMakeNull(c);
		}
	}
	static JSValueRef call_host(JSContextRef c, JSObjectRef f, JSObjectRef, size_t n, const JSValueRef args[], JSValueRef *) {
		Js *me = (Js *)JSObjectGetPrivate(JSContextGetGlobalObject(c)); Array a; a.resize(n > 0 ? n - 1 : 0); for (size_t i = 1; i < n; i++) a[i - 1] = in(c, args[i]);
		if (!me || n == 0) return JSValueMakeUndefined(c); return out(c, me->host.call(str(c, args[0]), a));
	}
protected:
	static void _bind_methods() {
		ClassDB::bind_method(D_METHOD("start", "source", "host"), &Js::start); ClassDB::bind_method(D_METHOD("run", "name", "args"), &Js::run);
		ClassDB::bind_static_method("Js", D_METHOD("v3", "floats"), &Js::v3); ClassDB::bind_static_method("Js", D_METHOD("pack", "p", "n", "k", "x", "kinds"), &Js::pack); ClassDB::bind_static_method("Js", D_METHOD("lines", "a", "b", "t", "k", "least"), &Js::lines);
	}
public:
	~Js() { if (cx) JSGlobalContextRelease(cx); }
	bool start(const String &src, const Callable &h) {
		host = h; JSClassDefinition d = kJSClassDefinitionEmpty; d.className = "Global"; JSClassRef k = JSClassCreate(&d); cx = JSGlobalContextCreate(k); JSClassRelease(k); JSObjectRef g = JSContextGetGlobalObject(cx); JSObjectSetPrivate(g, this);
		JSStringRef n = JSStringCreateWithUTF8CString("host"); JSObjectSetProperty(cx, g, n, JSObjectMakeFunctionWithCallback(cx, n, call_host), kJSPropertyAttributeNone, nullptr); JSStringRelease(n);
		CharString u = src.utf8(); JSStringRef s = JSStringCreateWithUTF8CString(u.get_data()), f = JSStringCreateWithUTF8CString("game.js"); JSValueRef e = nullptr; JSEvaluateScript(cx, s, nullptr, f, 1, &e); JSStringRelease(s); JSStringRelease(f); if (e) { fail(e); return false; } return true;
	}
	Variant run(const String &name, const Array &args) {
		JSObjectRef g = JSContextGetGlobalObject(cx); JSValueRef f = prop(cx, g, name.utf8().get_data()); if (!JSValueIsObject(cx, f)) return Variant();
		std::vector<JSValueRef> q; for (int i = 0; i < args.size(); i++) q.push_back(out(cx, args[i])); JSValueRef e = nullptr, r = JSObjectCallAsFunction(cx, (JSObjectRef)f, nullptr, q.size(), q.data(), &e); if (e) { fail(e); return Variant(); } return in(cx, r);
	}
	static PackedVector3Array v3(const PackedFloat32Array &f) { PackedVector3Array a; a.resize(f.size() / 3); if (a.size()) memcpy((void *)a.ptrw(), f.ptr(), a.size() * 12); return a; }
	// colour, glow and what it's made of, in four bytes a corner; normals in another four. kinds: [r, g, b, kind] by chroma
	static Array pack(const PackedFloat32Array &P, const PackedFloat32Array &N, const PackedFloat32Array &K, const PackedFloat32Array &X, const PackedFloat32Array &kinds) {
		int n = X.size(); PackedByteArray c, m; c.resize(n * 4); m.resize(n * 4); uint8_t *C = c.ptrw(); int8_t *M = (int8_t *)m.ptrw(); const float *p = P.ptr(), *nn = N.ptr(), *k = K.ptr(), *x = X.ptr(), *q = kinds.ptr(); int nk = kinds.size() / 4; float lr = -1, lg = -1, lb = -1; int kind = 0;
		for (int i = 0; i < n; i += 3) {
			float r = k[i * 3], g = k[i * 3 + 1], b = k[i * 3 + 2];
			if (r != lr || g != lg || b != lb) { lr = r; lg = g; lb = b; float mx = std::max(r, std::max(g, b)); if (mx <= 0) mx = 1; kind = 0; float bd = .035f; for (int j = 0; j < nk; j++) { float d = std::sqrt((r / mx - q[j * 4]) * (r / mx - q[j * 4]) + (g / mx - q[j * 4 + 1]) * (g / mx - q[j * 4 + 1]) + (b / mx - q[j * 4 + 2]) * (b / mx - q[j * 4 + 2])); if (d < bd) { bd = d; kind = (int)q[j * 4 + 3]; } } if (!kind && g > r * 1.12f && g > b * 1.3f) kind = 3; }
			int kk = kind; if (kk == 1) { const float *a = p + i * 9 / 3; float ux = a[3] - a[0], uy = a[4] - a[1], uz = a[5] - a[2], vx = a[6] - a[0], vy = a[7] - a[1], vz = a[8] - a[2], cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx; if (std::sqrt(cx * cx + cy * cy + cz * cz) * .5f > .03f) kk = 0; }
			for (int j = i; j < i + 3 && j < n; j++) { for (int h = 0; h < 3; h++) { C[j * 4 + h] = (uint8_t)std::min(255.f, std::max(0.f, k[j * 3 + h] * 255.f + .5f)); M[j * 4 + h] = (int8_t)std::lround(std::max(-1.f, std::min(1.f, nn[j * 3 + h])) * 127.f); } C[j * 4 + 3] = kk * 16 + std::min(15, (int)std::lround(x[j] * 10)); M[j * 4 + 3] = 0; }
		}
		Array a; a.push_back(c); a.push_back(m); return a;
	}
	// each pen line becomes four corners that know both its ends
	static Array lines(const PackedFloat32Array &A, const PackedFloat32Array &B, const PackedFloat32Array &T, const PackedFloat32Array &K, double least) {
		int n = T.size(), m = 0; const float *a = A.ptr(), *b = B.ptr(), *t = T.ptr(), *k = K.ptr(); for (int i = 0; i < n; i++) m += t[i] > least; PackedVector3Array v; v.resize(m * 4); PackedFloat32Array o; o.resize(m * 16); PackedColorArray c; c.resize(m * 4); PackedInt32Array x; x.resize(m * 6); Vector3 *V = v.ptrw(); float *O = o.ptrw(); Color *C = c.ptrw(); int32_t *I = x.ptrw(); int j = 0;
		for (int i = 0; i < n; i++) { if (!(t[i] > least)) continue; Vector3 p(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]), q(b[i * 3], b[i * 3 + 1], b[i * 3 + 2]);
			for (int h = 0; h < 4; h++) { const Vector3 &s = h < 2 ? p : q, &e = h < 2 ? q : p; V[j * 4 + h] = s; float *w = O + (j * 4 + h) * 4; w[0] = e.x; w[1] = e.y; w[2] = e.z; w[3] = (h == 0 || h == 3) ? -t[i] : t[i]; C[j * 4 + h] = Color(k[i * 3], k[i * 3 + 1], k[i * 3 + 2]); }
			const int f[6] = { 0, 1, 2, 1, 3, 2 }; for (int h = 0; h < 6; h++) I[j * 6 + h] = j * 4 + f[h]; j++; }
		Array r; r.push_back(v); r.push_back(o); r.push_back(c); r.push_back(x); return r;
	}
};
static void up(ModuleInitializationLevel l) { if (l == MODULE_INITIALIZATION_LEVEL_SCENE) ClassDB::register_class<Js>(); }
static void down(ModuleInitializationLevel) {}
extern "C" GDExtensionBool GDE_EXPORT js_init(GDExtensionInterfaceGetProcAddress p, GDExtensionClassLibraryPtr l, GDExtensionInitialization *r) { GDExtensionBinding::InitObject i(p, l, r); i.register_initializer(up); i.register_terminator(down); i.set_minimum_library_initialization_level(MODULE_INITIALIZATION_LEVEL_SCENE); return i.init(); }

#ifdef __ANDROID__ // JavaScriptCore was built against a newer C++ library than the one in Godot's app, and this is the one thing that's missing from it
#include <cstdlib>
#include <android/log.h>
extern "C" __attribute__((visibility("default"), used, noreturn)) void fc_verbose_abort(const char *f, ...) __asm__("_ZNSt6__ndk122__libcpp_verbose_abortEPKcz");
extern "C" void fc_verbose_abort(const char *f, ...) { __android_log_write(ANDROID_LOG_FATAL, "faircopy", f); std::abort(); }
#endif
