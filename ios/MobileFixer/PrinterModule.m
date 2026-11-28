// iOS side of NativeModules.Printer: same API as android/.../PrinterModule.kt.
// - printHtml / printSized: AirPrint dialog (real printers; "Save to Files" via the share button there).
// - shareHtml: renders the HTML to a JPG (or A4 PDF), keeps a copy in the app's Files folder and opens the share sheet.
// - shareTablePdf: long stock lists drawn straight into an A4 PDF (no WebView, any length).
// - shareImage: a photo with a caption (WhatsApp sends both).
// Files land in Documents/, which the Files app shows as "On My iPhone > Mobile Fixer" (UIFileSharingEnabled).
#import <React/RCTBridgeModule.h>
#import <React/RCTUtils.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

static const CGFloat A4W = 595, A4H = 842;

// Loads HTML in an off-screen WKWebView at a fixed CSS width and calls back once it (and its images) are drawn.
@interface MFPage : NSObject <WKNavigationDelegate>
@property (nonatomic, strong) WKWebView *web;
@property (nonatomic, copy) void (^done)(WKWebView *web, NSError *error);
@end

@implementation MFPage
- (void)finish:(NSError *)error {
  void (^d)(WKWebView *, NSError *) = self.done;
  self.done = nil; // also breaks the self -> block -> self cycle
  if (d) d(error ? nil : self.web, error);
}
- (void)webView:(WKWebView *)w didFinishNavigation:(WKNavigation *)n {
  // Same settle time as Android: data: images and fonts finish decoding after "load".
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.4 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ [self finish:nil]; });
}
- (void)webView:(WKWebView *)w didFailNavigation:(WKNavigation *)n withError:(NSError *)e { [self finish:e]; }
- (void)webView:(WKWebView *)w didFailProvisionalNavigation:(WKNavigation *)n withError:(NSError *)e { [self finish:e]; }
@end

@interface Printer : NSObject <RCTBridgeModule, UIPrintInteractionControllerDelegate>
@end

@implementation Printer {
  NSMutableSet<MFPage *> *_pages; // keeps pages alive while they load / print
  CGSize _paper;                  // printSized: wanted paper in points (zero = printer default)
}

RCT_EXPORT_MODULE(Printer)

+ (BOOL)requiresMainQueueSetup { return NO; }
- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }

- (instancetype)init {
  if ((self = [super init])) _pages = [NSMutableSet new];
  return self;
}

#pragma mark - HTML loading

// 1 CSS px = 1 pt at `width`; backgrounds kept when printing; no iOS text inflation.
static NSString *Prepared(NSString *html, CGFloat width) {
  NSString *head = [NSString stringWithFormat:
    @"<meta name=\"viewport\" content=\"width=%d, initial-scale=1\">"
    @"<style>html{-webkit-text-size-adjust:100%%}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}</style>", (int)width];
  NSRange r = [html rangeOfString:@"<head>" options:NSCaseInsensitiveSearch];
  if (r.location != NSNotFound) {
    NSMutableString *m = [html mutableCopy];
    [m insertString:head atIndex:NSMaxRange(r)];
    return m;
  }
  return [head stringByAppendingString:html];
}

- (void)load:(NSString *)html width:(CGFloat)width then:(void (^)(WKWebView *web, NSError *error))then {
  WKWebView *web = [[WKWebView alloc] initWithFrame:CGRectMake(-width * 3 - 1000, 0, width, 10) configuration:[WKWebViewConfiguration new]];
  web.opaque = YES;
  web.backgroundColor = UIColor.whiteColor;
  web.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
  [RCTKeyWindow() addSubview:web]; // attached but off screen, like Android: detached views may never lay out
  MFPage *page = [MFPage new];
  page.web = web;
  NSMutableSet *pages = _pages;
  // The caller owns `web` from here and removes it from the window when it is done with it.
  page.done = ^(WKWebView *w, NSError *e) {
    [pages removeObject:page];
    if (!w) [web removeFromSuperview];
    then(w, e);
  };
  web.navigationDelegate = page;
  [_pages addObject:page];
  [web loadHTMLString:Prepared(html, width) baseURL:nil];
}

#pragma mark - Files and sharing

static NSURL *OutFile(NSString *name) {
  NSString *safe = [[name componentsSeparatedByCharactersInSet:
    [[NSCharacterSet characterSetWithCharactersInString:@"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._-"] invertedSet]]
    componentsJoinedByString:@"_"];
  NSURL *docs = [NSFileManager.defaultManager URLsForDirectory:NSDocumentDirectory inDomains:NSUserDomainMask].firstObject;
  return [docs URLByAppendingPathComponent:safe];
}

- (void)share:(NSArray *)items {
  UIViewController *top = RCTPresentedViewController();
  if (!top) return;
  UIActivityViewController *vc = [[UIActivityViewController alloc] initWithActivityItems:items applicationActivities:nil];
  vc.popoverPresentationController.sourceView = top.view; // iPad: shown as a popover
  vc.popoverPresentationController.sourceRect = CGRectMake(CGRectGetMidX(top.view.bounds), CGRectGetMidY(top.view.bounds), 0, 0);
  vc.popoverPresentationController.permittedArrowDirections = 0;
  [top presentViewController:vc animated:YES completion:nil];
}

#pragma mark - Print

RCT_EXPORT_METHOD(printHtml:(NSString *)html jobName:(NSString *)jobName resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  [self print:html job:jobName paper:CGSizeZero resolve:resolve reject:reject];
}

// Paper in thousandths of an inch: 2x1 inch sticker = 2000 x 1000, 58 mm roll = 2283 x 11000.
RCT_EXPORT_METHOD(printSized:(NSString *)html jobName:(NSString *)jobName widthMils:(double)widthMils heightMils:(double)heightMils resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  [self print:html job:jobName paper:CGSizeMake(widthMils * 72 / 1000, heightMils * 72 / 1000) resolve:resolve reject:reject];
}

- (void)print:(NSString *)html job:(NSString *)job paper:(CGSize)paper resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject {
  CGFloat width = paper.width > 0 ? paper.width * 96 / 72 : 794; // CSS px of the paper width (A4 = 794)
  [self load:html width:width then:^(WKWebView *web, NSError *error) {
    if (!web) return reject(@"PRINT_FAILED", @"Could not open printing", error);
    UIPrintInteractionController *pc = UIPrintInteractionController.sharedPrintController;
    UIPrintInfo *info = [UIPrintInfo printInfo];
    info.jobName = job;
    info.outputType = UIPrintInfoOutputGeneral;
    pc.printInfo = info;
    pc.printFormatter = web.viewPrintFormatter;
    self->_paper = paper;
    pc.delegate = self;
    void (^finished)(UIPrintInteractionController *, BOOL, NSError *) = ^(UIPrintInteractionController *c, BOOL done, NSError *e) {
      c.delegate = nil;
      c.printFormatter = nil;
      [web removeFromSuperview];
      if (e) reject(@"PRINT_FAILED", e.localizedDescription ?: @"Could not print", e);
      else resolve(nil);
    };
    if (UIDevice.currentDevice.userInterfaceIdiom == UIUserInterfaceIdiomPad) {
      UIView *v = RCTPresentedViewController().view;
      [pc presentFromRect:CGRectMake(CGRectGetMidX(v.bounds), CGRectGetMidY(v.bounds), 1, 1) inView:v animated:YES completionHandler:finished];
    } else {
      [pc presentAnimated:YES completionHandler:finished];
    }
  }];
}

- (UIPrintPaper *)printInteractionController:(UIPrintInteractionController *)pc choosePaper:(NSArray<UIPrintPaper *> *)paperList {
  if (CGSizeEqualToSize(_paper, CGSizeZero)) return [UIPrintPaper bestPaperForPageSize:CGSizeMake(A4W, A4H) withPapersFromArray:paperList];
  return [UIPrintPaper bestPaperForPageSize:_paper withPapersFromArray:paperList];
}

#pragma mark - shareHtml

// widthPx = image width (1 CSS px = 1 image px). pdf = YES cuts the page into A4 pages (scaled to the page width).
RCT_EXPORT_METHOD(shareHtml:(NSString *)html widthPx:(double)widthPx fileName:(NSString *)fileName pdf:(BOOL)pdf resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  CGFloat width = MAX(widthPx, 10);
  [self load:html width:width then:^(WKWebView *web, NSError *error) {
    if (!web) return reject(@"SHARE_FAILED", @"Could not make the file", error);
    [web evaluateJavaScript:@"document.documentElement.scrollHeight" completionHandler:^(id h, NSError *e) {
      double raw = [h respondsToSelector:@selector(doubleValue)] ? [h doubleValue] : 400;
      CGFloat height = MIN(MAX(raw, 10), pdf ? 300000 : 20000); // JPG is one bitmap, so it stays capped
      CGRect frame = web.frame;
      frame.size.height = height;
      web.frame = frame;
      dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.3 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
        WKPDFConfiguration *cfg = [WKPDFConfiguration new];
        cfg.rect = CGRectMake(0, 0, width, height);
        [web createPDFWithConfiguration:cfg completionHandler:^(NSData *data, NSError *pe) {
          [web removeFromSuperview];
          if (!data) return reject(@"SHARE_FAILED", @"Could not make the file", pe);
          NSError *we = nil;
          NSURL *file = pdf ? [self a4From:data width:width height:height name:fileName error:&we]
                            : [self jpgFrom:data width:width height:height name:fileName error:&we];
          if (!file) return reject(@"SHARE_FAILED", @"Could not make the file", we);
          [self share:@[file]];
          resolve(file.lastPathComponent);
        }];
      });
    }];
  }];
}

// One tall vector page -> A4 pages, each showing the next page-height slice (same cut as Android).
- (NSURL *)a4From:(NSData *)data width:(CGFloat)width height:(CGFloat)height name:(NSString *)name error:(NSError **)error {
  CGDataProviderRef provider = CGDataProviderCreateWithCFData((__bridge CFDataRef)data);
  CGPDFDocumentRef doc = CGPDFDocumentCreateWithProvider(provider);
  CGDataProviderRelease(provider);
  CGPDFPageRef src = doc ? CGPDFDocumentGetPage(doc, 1) : NULL;
  if (!src) { if (doc) CGPDFDocumentRelease(doc); return nil; }
  CGRect box = CGPDFPageGetBoxRect(src, kCGPDFMediaBox);
  CGFloat scale = A4W / box.size.width;
  CGFloat sliceH = A4H / scale; // source points per A4 page
  NSURL *file = OutFile([name stringByAppendingString:@".pdf"]);
  UIGraphicsPDFRenderer *r = [[UIGraphicsPDFRenderer alloc] initWithBounds:CGRectMake(0, 0, A4W, A4H) format:[UIGraphicsPDFRendererFormat defaultFormat]];
  BOOL ok = [r writePDFToURL:file withActions:^(UIGraphicsPDFRendererContext *ctx) {
    for (CGFloat top = 0; top < box.size.height; top += sliceH) {
      [ctx beginPage];
      CGContextRef c = ctx.CGContext;
      CGContextSaveGState(c);
      CGFloat shown = MIN(sliceH, box.size.height - top) * scale;
      CGContextClipToRect(c, CGRectMake(0, 0, A4W, shown));
      // UIKit is y-down, PDF y-up: map the slice's top edge (PDF y = H - top) to the page top.
      CGContextTranslateCTM(c, 0, A4H);
      CGContextScaleCTM(c, 1, -1);
      CGContextTranslateCTM(c, -box.origin.x * scale, A4H - (box.origin.y + box.size.height - top) * scale);
      CGContextScaleCTM(c, scale, scale);
      CGContextDrawPDFPage(c, src);
      CGContextRestoreGState(c);
    }
  } error:error];
  CGPDFDocumentRelease(doc);
  return ok ? file : nil;
}

- (NSURL *)jpgFrom:(NSData *)data width:(CGFloat)width height:(CGFloat)height name:(NSString *)name error:(NSError **)error {
  CGDataProviderRef provider = CGDataProviderCreateWithCFData((__bridge CFDataRef)data);
  CGPDFDocumentRef doc = CGPDFDocumentCreateWithProvider(provider);
  CGDataProviderRelease(provider);
  CGPDFPageRef src = doc ? CGPDFDocumentGetPage(doc, 1) : NULL;
  if (!src) { if (doc) CGPDFDocumentRelease(doc); return nil; }
  CGRect box = CGPDFPageGetBoxRect(src, kCGPDFMediaBox);
  CGFloat scale = width / box.size.width; // image is exactly widthPx wide, like Android
  CGSize size = CGSizeMake(width, ceil(box.size.height * scale));
  UIGraphicsImageRendererFormat *fmt = [UIGraphicsImageRendererFormat preferredFormat];
  fmt.scale = 1;
  fmt.opaque = YES;
  UIImage *img = [[[UIGraphicsImageRenderer alloc] initWithSize:size format:fmt] imageWithActions:^(UIGraphicsImageRendererContext *ctx) {
    CGContextRef c = ctx.CGContext;
    [UIColor.whiteColor setFill];
    CGContextFillRect(c, CGRectMake(0, 0, size.width, size.height));
    CGContextTranslateCTM(c, 0, size.height);
    CGContextScaleCTM(c, scale, -scale);
    CGContextTranslateCTM(c, -box.origin.x, -box.origin.y);
    CGContextDrawPDFPage(c, src);
  }];
  CGPDFDocumentRelease(doc);
  NSURL *file = OutFile([name stringByAppendingString:@".jpg"]);
  return [UIImageJPEGRepresentation(img, 0.95) writeToURL:file options:NSDataWritingAtomic error:error] ? file : nil;
}

#pragma mark - shareTablePdf

// Long lists (stock, sold phones) as an A4 PDF drawn directly: no height limit and fast for thousands of rows.
// widths = column fractions (sum 1). Column headings repeat on every page; long cells are cut with "…".
RCT_EXPORT_METHOD(shareTablePdf:(NSString *)title subtitle:(NSString *)subtitle headers:(NSArray *)headers widths:(NSArray *)widths rows:(NSArray *)rows fileName:(NSString *)fileName resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    const CGFloat margin = 28, rowH = 15, usable = A4W - 2 * margin;
    NSMutableArray<NSNumber *> *xs = [NSMutableArray arrayWithObject:@(margin)];
    for (id w in widths) [xs addObject:@(xs.lastObject.doubleValue + [w doubleValue] * usable)];

    NSMutableParagraphStyle *cut = [NSMutableParagraphStyle new];
    cut.lineBreakMode = NSLineBreakByTruncatingTail;
    NSDictionary *text = @{ NSFontAttributeName: [UIFont systemFontOfSize:8.5], NSForegroundColorAttributeName: UIColor.blackColor, NSParagraphStyleAttributeName: cut };
    NSDictionary *bold = @{ NSFontAttributeName: [UIFont boldSystemFontOfSize:8.5], NSForegroundColorAttributeName: UIColor.blackColor, NSParagraphStyleAttributeName: cut };
    NSDictionary *titleA = @{ NSFontAttributeName: [UIFont boldSystemFontOfSize:16], NSForegroundColorAttributeName: [UIColor colorWithRed:47/255.0 green:91/255.0 blue:211/255.0 alpha:1] };
    NSDictionary *subA = @{ NSFontAttributeName: [UIFont systemFontOfSize:10], NSForegroundColorAttributeName: UIColor.darkGrayColor };
    NSDictionary *pageA = @{ NSFontAttributeName: [UIFont systemFontOfSize:8.5], NSForegroundColorAttributeName: UIColor.grayColor };
    UIColor *line = [UIColor colorWithWhite:204/255.0 alpha:1];
    UIColor *head = [UIColor colorWithRed:234/255.0 green:242/255.0 blue:1 alpha:1];
    NSString *(^str)(id) = ^NSString *(id v) { return [v isKindOfClass:NSString.class] ? v : ([v isKindOfClass:NSNull.class] || !v ? @"" : [v description]); };

    NSURL *file = OutFile([fileName stringByAppendingString:@".pdf"]);
    NSError *error = nil;
    UIGraphicsPDFRenderer *r = [[UIGraphicsPDFRenderer alloc] initWithBounds:CGRectMake(0, 0, A4W, A4H) format:[UIGraphicsPDFRendererFormat defaultFormat]];
    BOOL ok = [r writePDFToURL:file withActions:^(UIGraphicsPDFRendererContext *ctx) {
      __block NSInteger n = 0;
      __block CGFloat y = 0;
      void (^cells)(NSArray *, NSDictionary *) = ^(NSArray *values, NSDictionary *attrs) {
        for (NSUInteger i = 0; i < values.count && i + 1 < xs.count; i++) {
          CGFloat x = xs[i].doubleValue;
          [str(values[i]) drawWithRect:CGRectMake(x + 3, y + 2.5, xs[i + 1].doubleValue - x - 6, 11)
                               options:NSStringDrawingUsesLineFragmentOrigin | NSStringDrawingTruncatesLastVisibleLine attributes:attrs context:nil];
        }
        [line setFill];
        UIRectFill(CGRectMake(margin, y + rowH - 0.25, usable, 0.5));
        y += rowH;
      };
      void (^newPage)(void) = ^{
        [ctx beginPage];
        n++;
        y = margin;
        if (n == 1) {
          [str(title) drawAtPoint:CGPointMake(margin, y) withAttributes:titleA];
          [str(subtitle) drawAtPoint:CGPointMake(margin, y + 20) withAttributes:subA];
          y += 42;
        }
        [head setFill];
        UIRectFill(CGRectMake(margin, y, usable, rowH));
        cells(headers, bold);
        [[NSString stringWithFormat:@"Page %ld", (long)n] drawAtPoint:CGPointMake(A4W - margin - 30, A4H - 24) withAttributes:pageA];
      };
      newPage();
      for (id row in rows) {
        if (y + rowH > A4H - margin - 10) newPage();
        cells([row isKindOfClass:NSArray.class] ? row : @[], text);
      }
    } error:&error];
    dispatch_async(dispatch_get_main_queue(), ^{
      if (!ok) return reject(@"SHARE_FAILED", @"Could not make the PDF", error);
      [self share:@[file]];
      resolve(file.lastPathComponent);
    });
  });
}

#pragma mark - shareImage

// Shares a picture (base64, e.g. a stock phone photo) with a caption: WhatsApp sends both together.
RCT_EXPORT_METHOD(shareImage:(NSString *)base64 fileName:(NSString *)fileName text:(NSString *)text resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject) {
  NSData *data = [[NSData alloc] initWithBase64EncodedString:base64 options:NSDataBase64DecodingIgnoreUnknownCharacters];
  UIImage *img = data ? [UIImage imageWithData:data] : nil;
  if (!img) return reject(@"SHARE_FAILED", @"Could not share the photo", nil);
  [self share:text.length ? @[img, text] : @[img]];
  resolve(nil);
}

@end
