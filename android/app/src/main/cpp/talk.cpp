#include <atomic>
#include <jni.h>
#include <string>

#include "ggml-backend.h"
#include "whisper.h"

// The words of one stretch of speech, for Talk.java.

static std::atomic<bool> stopped{false};

static std::string text(JNIEnv *env, jstring s) {
    const char *c = env->GetStringUTFChars(s, nullptr);
    std::string out(c ? c : "");
    if (c) env->ReleaseStringUTFChars(s, c);
    return out;
}

extern "C" JNIEXPORT jlong JNICALL
Java_com_hamzahkojai_timelessjourney_Talk_open(JNIEnv *env, jclass, jstring libs, jstring model) {
    static bool loaded = false;
    if (!loaded) {
        ggml_backend_load_all_from_path(text(env, libs).c_str());
        loaded = true;
    }
    if (ggml_backend_dev_count() == 0) return 0;
    whisper_context_params p = whisper_context_default_params();
    p.use_gpu = false;
    return reinterpret_cast<jlong>(whisper_init_from_file_with_params(text(env, model).c_str(), p));
}

extern "C" JNIEXPORT void JNICALL
Java_com_hamzahkojai_timelessjourney_Talk_shut(JNIEnv *, jclass, jlong at) {
    whisper_free(reinterpret_cast<whisper_context *>(at));
}

extern "C" JNIEXPORT void JNICALL
Java_com_hamzahkojai_timelessjourney_Talk_stopNow(JNIEnv *, jclass, jboolean yes) {
    stopped = yes;
}

// Bytes rather than a string: what the model writes isn't always whole letters, and Java would crash on those.
extern "C" JNIEXPORT jbyteArray JNICALL
Java_com_hamzahkojai_timelessjourney_Talk_words(JNIEnv *env, jclass, jlong at, jfloatArray sound, jstring style, jint threads) {
    auto *ctx = reinterpret_cast<whisper_context *>(at);
    const std::string prompt = text(env, style);
    whisper_full_params p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    p.greedy.best_of = 1;
    p.n_threads = threads;
    // The language is only a hint. English words stay English, and nothing is translated.
    p.language = "ms";
    p.translate = false;
    p.no_context = true;
    p.no_timestamps = true;
    p.print_progress = p.print_realtime = p.print_special = p.print_timestamps = false;
    p.initial_prompt = prompt.c_str();
    p.abort_callback = [](void *) { return stopped.load(); };

    const jsize n = env->GetArrayLength(sound);
    jfloat *pcm = env->GetFloatArrayElements(sound, nullptr);
    if (!pcm) return nullptr;
    const int bad = whisper_full(ctx, p, pcm, n);
    env->ReleaseFloatArrayElements(sound, pcm, JNI_ABORT);
    if (bad) return nullptr;

    std::string out;
    for (int i = 0; i < whisper_full_n_segments(ctx); i++) out += whisper_full_get_segment_text(ctx, i);
    jbyteArray r = env->NewByteArray(static_cast<jsize>(out.size()));
    if (r) env->SetByteArrayRegion(r, 0, static_cast<jsize>(out.size()), reinterpret_cast<const jbyte *>(out.data()));
    return r;
}
