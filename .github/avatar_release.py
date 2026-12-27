"""Strict reader for Core's metadata-free, single-IDAT canonical avatar PNGs."""
from base64 import b64decode, b64encode
from hashlib import sha256
import struct
import zlib

from character_data import require

MAX_IMAGE = 256 * 1024
STRIDE = 1 + 4 * 192
ROWS = 320
# Only the reviewed calico base has a matching tea/sleep animation set. Hash the
# unfiltered scanlines (including zero filter bytes), independent of zlib version.
CALICO_PIXELS = "d19ecb0bfd5cf5de2f6632dc240c19fee763cf94f00269a35437fda2fe899a09"


def pixels(raw):
    require(len(raw) <= MAX_IMAGE and raw.startswith(b"\x89PNG\r\n\x1a\n"), "Invalid avatar PNG")
    pos = 8
    parts = {}
    for tag in (b"IHDR", b"IDAT", b"IEND"):
        require(pos + 12 <= len(raw), "Truncated avatar")
        length, kind = struct.unpack_from(">I4s", raw, pos)
        end = pos + 8 + length
        require(kind == tag and end + 4 <= len(raw) and
                zlib.crc32(raw[pos+4:end]) == struct.unpack_from(">I", raw, end)[0], "Invalid avatar chunk")
        parts[tag] = raw[pos+8:end]
        pos = end + 4
    require(pos == len(raw) and not parts[b"IEND"] and
            parts[b"IHDR"] == struct.pack(">IIBBBBB", 192, 320, 8, 6, 0, 0, 0), "Unsupported PNG format")
    decoder = zlib.decompressobj()
    try:
        scan = decoder.decompress(parts[b"IDAT"], STRIDE * ROWS + 1)
    except zlib.error:
        raise ValueError("Damaged avatar") from None
    require(len(scan) == STRIDE * ROWS and decoder.eof and not decoder.unused_data
            and not decoder.unconsumed_tail and not any(scan[::STRIDE]), "Invalid PNG scanlines")
    occupied = [0] * 15
    for y in range(ROWS):
        for x in range(192):
            alpha = y * STRIDE + 4 + x * 4
            if scan[alpha]:
                occupied[y//64 * 3 + x//64] += 1
            elif any(scan[alpha-3:alpha]):
                raise ValueError("Unexpected data in transparent pixel")
    require(all(0 < n < 4096 for n in occupied[:13]) and not any(occupied[13:]), "Invalid avatar frames")
    return scan


def checked_avatar(avatar):
    require(isinstance(avatar, dict) and set(avatar) == {"sprite", "effect", "route", "png"}
            and type(avatar["sprite"]) is int and 0 <= avatar["sprite"] <= 3
            and avatar["effect"] in ("none", "mushrooms", "stars")
            and avatar["route"] in ("default", "town-roam"), "Invalid avatar settings")
    view = {key: avatar[key] for key in ("sprite", "effect", "route")}
    encoded = avatar["png"]
    if encoded is None:
        return {**view, "sha256": None}, None
    require(isinstance(encoded, str) and len(encoded) <= 4 * ((MAX_IMAGE + 2) // 3), "Invalid avatar payload")
    raw = b64decode(encoded, validate=True)
    require(b64encode(raw).decode("ascii") == encoded, "Non-canonical avatar encoding")
    pixel_hash = sha256(pixels(raw)).hexdigest()
    return {**view, "sha256": sha256(raw).hexdigest()}, (raw, pixel_hash)


def published_art(roster, profiles, images, *, allow_legacy_art):
    """Select only approved binding data. Never accept a path or alias from a snapshot."""
    rendered, files, embedded = {}, set(), {}
    owners = {entry["role"]: account for account, entry in roster.items()}
    for profile in profiles:
        account = profile["id"][7:]
        legacy = roster.get(account, {"role": profile["id"], "sprite": 0})
        role = legacy["role"]
        require(owners.get(role, account) == account, "Ambiguous visual binding")
        base = f"assets/characters/custom/{role}"
        if "avatar" not in profile:
            # Only offline previews may infer artwork from a legacy binding.
            art = legacy.copy() if allow_legacy_art else {"role": role, "sprite": 0}
            if art.get("appearance") == "custom":
                files.add(base + ".png")
        else:
            avatar = profile["avatar"]
            art = {"role": role, "sprite": avatar["sprite"]}
            if avatar["effect"] != "none":
                art["footstepEffect"] = avatar["effect"]
            if avatar["route"] != "default":
                art["idleRoute"] = avatar["route"]
            if avatar["sha256"]:
                raw, pixel_hash = images[account]
                embedded[base + ".png"] = raw
                art.update(appearance="custom", avatarSha256=avatar["sha256"])
                if legacy.get("poseControls"):
                    art["poseControls"] = True
                if legacy.get("animationSet") == "calico" and pixel_hash == CALICO_PIXELS:
                    art.update(animationSet="calico", characterScale=legacy.get("characterScale", 1))
        if art.get("animationSet") == "calico":
            files.update([base + "-tea.png", base + "-sleep.png"])
        rendered[account] = {**art, "name": profile["name"], "memberType": profile["memberType"]}
    require(not files.intersection(embedded), "Overlapping artwork")
    return rendered, files, embedded
