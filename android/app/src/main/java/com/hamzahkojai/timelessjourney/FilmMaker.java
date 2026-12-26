package com.hamzahkojai.timelessjourney;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.annotation.OptIn;
import androidx.media3.common.C;
import androidx.media3.common.Effect;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.audio.BaseAudioProcessor;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.effect.BitmapOverlay;
import androidx.media3.effect.MatrixTransformation;
import androidx.media3.effect.OverlayEffect;
import androidx.media3.effect.Presentation;
import androidx.media3.effect.RgbMatrix;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.EditedMediaItemSequence;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;
import java.io.File;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;

/** Puts photos, clips, words and a song together into one video. Everything runs on the main thread, as Transformer wants. */
@OptIn(markerClass = UnstableApi.class)
class FilmMaker {

    static class Scene {
        File file;
        boolean clip;
        /** Words, and whatever else lies on top. Null for none. */
        File over;
        long ms;
    }

    interface Watcher {
        void progress(int percent);

        /** The finished file, or null when it failed. */
        void end(File film);
    }

    /** How long it may go without writing anything before it counts as stuck. Old phones need more than the usual 25 seconds. */
    static long patience = 90_000;
    private static final long FADE = 280_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private Transformer maker;
    private File out;
    private Watcher watcher;

    void start(Context ctx, List<Scene> scenes, File song, long songFrom, int w, int h, File out, Watcher watcher) {
        this.out = out;
        this.watcher = watcher;
        List<EditedMediaItem> items = new ArrayList<>();
        long total = 0;
        for (int i = 0; i < scenes.size(); i++) {
            Scene s = scenes.get(i);
            total += s.ms * 1000;
            MediaItem.Builder m = new MediaItem.Builder().setUri(Uri.fromFile(s.file));
            if (s.clip) m.setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder().setEndPositionMs(s.ms).build());
            else m.setImageDurationMs(s.ms);
            List<Effect> effects = new ArrayList<>();
            effects.add(Presentation.createForWidthAndHeight(w, h, s.clip ? Presentation.LAYOUT_SCALE_TO_FIT : Presentation.LAYOUT_SCALE_TO_FIT_WITH_CROP));
            if (!s.clip) effects.add(new Drift(s.ms * 1000, i % 2 == 0));
            Bitmap over = s.over == null ? null : BitmapFactory.decodeFile(s.over.getPath());
            if (over != null) {
                if (over.getWidth() != w) over = Bitmap.createScaledBitmap(over, w, h, true);
                effects.add(new OverlayEffect(List.of(BitmapOverlay.createStaticBitmapOverlay(over))));
            }
            effects.add(new Dip(s.ms * 1000, items.isEmpty()));
            EditedMediaItem.Builder e = new EditedMediaItem.Builder(m.build()).setEffects(new Effects(List.of(), effects));
            if (!s.clip) e.setFrameRate(30);
            // A clip keeps its own sound only when there is no song over it.
            if (song != null) e.setRemoveAudio(true);
            items.add(e.build());
        }
        EditedMediaItemSequence pictures = song != null
            ? EditedMediaItemSequence.withVideoFrom(items)
            : EditedMediaItemSequence.withAudioAndVideoFrom(items);
        List<EditedMediaItemSequence> all = new ArrayList<>(List.of(pictures));
        if (song != null) {
            MediaItem tune = new MediaItem.Builder()
                .setUri(Uri.fromFile(song))
                .setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder().setStartPositionMs(songFrom).build())
                .build();
            all.add(EditedMediaItemSequence.withAudioFrom(List.of(new EditedMediaItem.Builder(tune).setRemoveVideo(true).build())).buildUpon().setIsLooping(true).build());
        }
        Composition whole = new Composition.Builder(all)
            .setEffects(new Effects(List.of(new Ending(total)), List.of()))
            .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
            .build();
        maker = new Transformer.Builder(ctx)
            .setVideoMimeType(MimeTypes.VIDEO_H264)
            .setAudioMimeType(MimeTypes.AUDIO_AAC)
            .setPortraitEncodingEnabled(true)
            .setMaxDelayBetweenMuxerSamplesMs(patience)
            .addListener(
                new Transformer.Listener() {
                    @Override
                    public void onCompleted(@NonNull Composition c, @NonNull ExportResult r) {
                        finish(FilmMaker.this.out);
                    }

                    @Override
                    public void onError(@NonNull Composition c, @NonNull ExportResult r, @NonNull ExportException e) {
                        android.util.Log.e("Film", "export", e);
                        FilmMaker.this.out.delete();
                        finish(null);
                    }
                }
            )
            .build();
        maker.start(whole, out.getPath());
        main.postDelayed(this::look, 300);
    }

    private void look() {
        if (maker == null) return;
        ProgressHolder p = new ProgressHolder();
        if (maker.getProgress(p) == Transformer.PROGRESS_STATE_AVAILABLE) watcher.progress(p.progress);
        main.postDelayed(this::look, 300);
    }

    private void finish(File film) {
        if (maker == null) return;
        maker = null;
        watcher.end(film);
    }

    void cancel() {
        if (maker == null) return;
        maker.cancel();
        out.delete();
        finish(null);
    }

    /** Times count from the first picture of the scene, wherever the scene lies in the film. */
    private static class Clock {

        private long first = C.TIME_UNSET;

        long since(long us) {
            if (first == C.TIME_UNSET) first = us;
            return Math.max(0, us - first);
        }
    }

    /** A photo is never quite still: it comes closer, or moves away. */
    private static class Drift implements MatrixTransformation {

        private final Clock clock = new Clock();
        private final long length;
        private final boolean closer;

        Drift(long length, boolean closer) {
            this.length = length;
            this.closer = closer;
        }

        @NonNull
        @Override
        public Matrix getMatrix(long us) {
            float k = Math.min(1, clock.since(us) / (float) length);
            float s = 1.02f + 0.09f * (closer ? k : 1 - k);
            Matrix m = new Matrix();
            m.setScale(s, s);
            return m;
        }
    }

    /** Dark for a moment between one scene and the next. */
    private static class Dip implements RgbMatrix {

        private final Clock clock = new Clock();
        private final long length;
        /** The first scene starts lit: galleries show the first frame as the film's picture. */
        private final boolean first;

        Dip(long length, boolean first) {
            this.length = length;
            this.first = first;
        }

        @NonNull
        @Override
        public float[] getMatrix(long us, boolean hdr) {
            long t = clock.since(us);
            float k = Math.max(0, Math.min(1, (first ? length - t : Math.min(t, length - t)) / (float) FADE));
            return new float[] { k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1 };
        }
    }

    /** Lets the sound die away over the last two seconds. */
    static class Ending extends BaseAudioProcessor {

        private final long totalUs;
        private long frames = 0;

        Ending(long totalUs) {
            this.totalUs = totalUs;
        }

        @NonNull
        @Override
        protected AudioProcessor.AudioFormat onConfigure(AudioProcessor.AudioFormat f) throws AudioProcessor.UnhandledAudioFormatException {
            if (f.encoding != C.ENCODING_PCM_16BIT) throw new AudioProcessor.UnhandledAudioFormatException(f);
            return f;
        }

        @Override
        public void queueInput(ByteBuffer in) {
            ByteBuffer to = replaceOutputBuffer(in.remaining());
            int channels = inputAudioFormat.channelCount;
            while (in.remaining() >= channels * 2) {
                long left = totalUs - frames * 1_000_000L / inputAudioFormat.sampleRate;
                float k = Math.max(0, Math.min(1, left / 2_000_000f));
                for (int c = 0; c < channels; c++) to.putShort((short) (in.getShort() * k));
                frames++;
            }
            in.position(in.limit());
            to.flip();
        }
    }
}
