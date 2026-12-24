package in.clinictoken.app;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** Lets the app chosen in "Share" read one file, the QR picture, and nothing else. */
public class ShareProvider extends ContentProvider {
  static final String FILE = "clinic-qr.png";
  static final Uri URI = Uri.parse("content://in.clinictoken.app.share/" + FILE);

  private File file() {
    return new File(getContext().getCacheDir(), FILE);
  }

  @Override
  public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
    if (!URI.equals(uri) || !"r".equals(mode)) throw new FileNotFoundException();
    return ParcelFileDescriptor.open(file(), ParcelFileDescriptor.MODE_READ_ONLY);
  }

  @Override
  public Cursor query(Uri uri, String[] projection, String selection, String[] args, String sort) {
    MatrixCursor c = new MatrixCursor(new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
    c.addRow(new Object[] {FILE, file().length()});
    return c;
  }

  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri uri) { return "image/png"; }
  @Override public Uri insert(Uri uri, ContentValues values) { return null; }
  @Override public int delete(Uri uri, String selection, String[] args) { return 0; }
  @Override public int update(Uri uri, ContentValues values, String selection, String[] args) { return 0; }
}
