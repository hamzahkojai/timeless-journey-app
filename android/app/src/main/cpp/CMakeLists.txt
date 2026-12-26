cmake_minimum_required(VERSION 3.22)
project(talk LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(BUILD_SHARED_LIBS ON)
set(WHISPER_BUILD_TESTS OFF)
set(WHISPER_BUILD_EXAMPLES OFF)
set(WHISPER_BUILD_SERVER OFF)
set(GGML_OPENMP OFF)
set(GGML_NATIVE OFF)
# The part that does the sums is built once for each kind of phone processor, and the best one is chosen on the phone.
set(GGML_BACKEND_DL ON)
if (ANDROID_ABI STREQUAL "arm64-v8a")
    set(GGML_CPU_ALL_VARIANTS ON)
else ()
    # Only for the emulator. Without a real processor under it, it reads past the end of memory for some vector instructions.
    add_compile_options(-fno-vectorize -fno-slp-vectorize)
    foreach (x SSE42 AVX AVX2 BMI2 FMA F16C)
        set(GGML_${x} OFF)
    endforeach ()
endif ()

include(FetchContent)
FetchContent_Declare(whisper
    URL https://github.com/ggml-org/whisper.cpp/archive/refs/tags/v1.8.5.tar.gz
    URL_HASH SHA256=cd702189cb5e608c8bc487f4b151db593c4455925b37cc06ef76b44861911db1)
FetchContent_MakeAvailable(whisper)

add_library(talk SHARED talk.cpp)
target_link_libraries(talk whisper)
