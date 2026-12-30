import assert from 'node:assert/strict';
import test from 'node:test';
import { FEATURE_MODES } from '../features/registry.ts';
import { formatMessage, getTranslations } from './i18n.ts';

test('all three languages (en, hi, ne) provide complete non-empty UI, Homework, and Image Mode translations', () => {
  for (const lang of ['en', 'hi', 'ne'] as const) {
    const t = getTranslations(lang);
    assert.ok(t.emptyHeadline.length > 0);
    assert.ok(t.tapToStart.length > 0);
    assert.equal(t.suggestions.length, 5);
    assert.ok(t.suggestions.some((s) => /news|खबर|समाचार/i.test(s.label)));
    for (const s of t.suggestions) {
      assert.ok(s.label.length > 0);
      assert.ok(s.prompt.length > 0);
    }
    assert.ok(t.homeworkEmptyHeadline.length > 0);
    assert.equal(t.homeworkSuggestions.length, 3);

    // Stage 4 Image Mode keys
    assert.ok(t.imagePill.length > 0);
    assert.ok(t.imageModeBanner.length > 0);
    assert.ok(t.imageNewChatToast.length > 0);
    assert.ok(t.imageEmptyHeadline.length > 0);
    assert.equal(t.imageSuggestions.length, 4);
    for (const s of t.imageSuggestions) {
      assert.ok(s.label.length > 0);
      assert.ok(s.prompt.length > 0);
    }
    assert.ok(t.imageStyles.photo.length > 0);
    assert.ok(t.imageStyles.cartoon.length > 0);
    assert.ok(t.imageStyles.watercolor.length > 0);
    assert.ok(t.imageStyles.diagram.length > 0);
    assert.ok(t.imageDrawing.length > 0);
    assert.ok(t.imageMadeWithAi.length > 0);
    assert.ok(t.imageMadeWithPuter.length > 0);
    assert.ok(t.imageMadeWithSvg.length > 0);
    assert.ok(t.imageFallbackToast.length > 0);
    assert.ok(t.imageDownloadBtn.length > 0);
    assert.ok(t.imageMakeAnother.length > 0);
    assert.ok(t.imageUseAsVideoStart.length > 0);
    assert.ok(t.imageVideoStartSaved.length > 0);
    assert.ok(t.imageRecentGallery.length > 0);
    assert.ok(t.imageCopyPromptBtn.length > 0);
    assert.ok(t.imageRegenerateBtn.length > 0);
    assert.ok(t.imageVariationBtn.length > 0);
    assert.ok(t.imagesLeftToday.length > 0);
    assert.ok(t.imageDailyLimitReached.length > 0);
    assert.ok(t.imageCreditsFinished.length > 0);
    assert.ok(t.imageUpgradeBtn.length > 0);
    assert.ok(t.showFullPrompt.length > 0);
    const imgUsage = formatMessage(t.imagesUsageFormat, { used: 2, limit: 6 });
    assert.ok(imgUsage.includes('2'));
    assert.ok(imgUsage.includes('6'));
    const imgToday = formatMessage(t.imagesTodayFormat, { used: 2, limit: 6 });
    assert.ok(imgToday.includes('2'));
    assert.ok(imgToday.includes('6'));

    assert.ok(t.accountSection.length > 0);
    assert.ok(t.signInGoogle.length > 0);
    assert.ok(t.signOut.length > 0);
    assert.ok(t.cloudSyncActive.length > 0);
    assert.ok(t.cloudSyncGuest.length > 0);
    assert.ok(t.signInError.length > 0);
    const formatted = formatMessage(t.messagesLeftToday, { count: 42 });
    assert.ok(formatted.includes('42'));

    assert.ok(t.videoPill.length > 0);
    assert.ok(t.videoEmptyHeadline.length > 0);
    assert.equal(t.videoSuggestions.length, 3);
    assert.ok(t.videoLooks.realistic.length > 0);
    assert.ok(t.videoLooks['3d'].length > 0);
    assert.ok(t.videoLooks.cartoon.length > 0);
    assert.ok(t.videoLooks.educational.length > 0);
    assert.ok(t.videoDailyLimitReached.length > 0);
    const vidToday = formatMessage(t.videoTodayFormat, { used: 0, limit: 1 });
    assert.ok(vidToday.includes('0'));
    assert.ok(vidToday.includes('1'));

    assert.ok(t.animatePill.length > 0);
    assert.ok(t.animateEmptyHeadline.length > 0);
    assert.ok(t.animateImprovesNote.length > 0);
    assert.ok(!/training/i.test(t.animateImprovesNote));
    assert.equal(t.animateSuggestions.length, 3);

    assert.ok(t.accentLabel.length > 0);
    assert.ok(t.accentNames.ocean.length > 0);
    assert.ok(t.accentNames.emerald.length > 0);
    assert.ok(t.accentNames.violet.length > 0);
    assert.ok(t.accentNames.amber.length > 0);
    assert.ok(t.accentNames.rose.length > 0);
  }
});

test('feature registry contains all 6 enabled modes (chat, homework, classwork, image, animate, tasks)', () => {
  assert.equal(FEATURE_MODES.length, 6);
  assert.deepEqual(
    FEATURE_MODES.map((m) => [m.id, m.enabled]),
    [
      ['chat', true],
      ['homework', true],
      ['classwork', true],
      ['image', true],
      ['animate', true],
      ['tasks', true],
    ],
  );
});
