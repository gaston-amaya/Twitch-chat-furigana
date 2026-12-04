import os
import zipfile

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT_DIR = os.path.join(ROOT_DIR, "extension")
OUT_EXT_ZIP = os.path.join(ROOT_DIR, "twitch-chat-furigana.zip")
OUT_SRC_ZIP = os.path.join(ROOT_DIR, "twitch-chat-furigana-source.zip")

EXCLUDED_DIRS = {"node_modules", ".git", "__pycache__", "screenshots"}


def build_extension_zip():
    with zipfile.ZipFile(OUT_EXT_ZIP, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for dirpath, _dirnames, filenames in os.walk(EXT_DIR):
            for fname in sorted(filenames):
                full_path = os.path.join(dirpath, fname)
                rel_path = os.path.relpath(full_path, EXT_DIR).replace("\\", "/")
                zf.write(full_path, arcname=rel_path)

    size_mb = os.path.getsize(OUT_EXT_ZIP) / (1024 * 1024)
    print(f"Created extension package: {OUT_EXT_ZIP} ({size_mb:.2f} MB)")


def build_source_zip():
    with zipfile.ZipFile(OUT_SRC_ZIP, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for dirpath, dirnames, filenames in os.walk(ROOT_DIR):
            dirnames[:] = sorted([d for d in dirnames if d not in EXCLUDED_DIRS])
            for fname in sorted(filenames):
                if fname.endswith(".zip"):
                    continue
                full_path = os.path.join(dirpath, fname)
                rel_path = os.path.relpath(full_path, ROOT_DIR).replace("\\", "/")
                zf.write(full_path, arcname=rel_path)

    size_mb = os.path.getsize(OUT_SRC_ZIP) / (1024 * 1024)
    print(f"Created AMO source archive: {OUT_SRC_ZIP} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    build_extension_zip()
    build_source_zip()
