#!/usr/bin/env python3
"""
Upload a batch from Bridge to the Omelora Learning Library on Kolibri Studio.

1. In Bridge, open Review Resources, then Batches, and download the package. Unzip it.
2. Check it. This needs nothing installed and uploads nothing:
       python3 chef.py --check path/to/package
3. Install the uploader and upload to the staging area, where you can look before anything goes live:
       python3 -m pip install ricecooker
       OMELORA_PACKAGE=path/to/package python3 chef.py --token=path/to/token.txt
4. Open the link it prints, compare the changes and deploy them. Publishing is a separate button in Kolibri Studio.
5. Record each step on the batch's page in Bridge.

Keep the token in its own file outside this folder. Resources keep the same ID, so uploading a newer version replaces the
old one. A channel holds everything from its latest upload, so OMELORA_PACKAGE can list several packages, separated by ":".
Later packages win when a resource is in more than one.
"""
import json
import os
import sys
from pathlib import Path

LICENSES = {  # Bridge's names, and Kolibri's.
    "CC BY 4.0": "CC BY", "CC BY 3.0": "CC BY", "CC BY-SA 4.0": "CC BY-SA", "CC BY-NC 4.0": "CC BY-NC",
    "CC BY-NC-SA 4.0": "CC BY-NC-SA", "CC0 or public domain": "Public Domain",
}


def read_packages(paths):
    """Every resource in the packages, by ID. Stops with a plain message if something is missing."""
    resources, channel, problems = {}, None, []
    for folder in paths:
        root = Path(folder).expanduser().resolve()
        try:
            manifest = json.loads((root / "manifest.json").read_text("utf-8"))
        except (OSError, ValueError) as error:
            sys.exit(f"We couldn't read manifest.json in {root}: {error}")
        if not manifest.get("channel"):
            sys.exit(f"{root.name} isn't for Kolibri. It's for {manifest.get('destination', 'another organization')}.")
        channel = manifest["channel"]
        for r in manifest["resources"]:
            files = {}
            for kind in ("student", "teacher"):
                if not r.get(kind):
                    continue
                path = (root / r[kind]).resolve()
                # A file has to be inside the package, and has to be a PDF.
                if root not in path.parents or not path.is_file():
                    problems.append(f"{r['title']}: the {kind} file is missing.")
                elif path.read_bytes()[:5] != b"%PDF-":
                    problems.append(f"{r['title']}: the {kind} file isn't a PDF.")
                files[kind] = str(path)
            if "student" not in files:
                problems.append(f"{r['title']}: there's no student file.")
            if r["license"] not in LICENSES:
                problems.append(f"{r['title']}: we don't recognize the license \"{r['license']}\".")
            if r["id"] not in resources or resources[r["id"]]["version"] <= r["version"]:
                resources[r["id"]] = {**r, "files": files}
    if problems:
        sys.exit("Please fix these first:\n" + "\n".join(f" - {p}" for p in problems))
    return channel, list(resources.values())


def make_chef(channel, resources):
    from le_utils.constants import roles
    from le_utils.constants.languages import getlang_by_name
    from ricecooker.chefs import SushiChef
    from ricecooker.classes.files import DocumentFile
    from ricecooker.classes.licenses import get_license
    from ricecooker.classes.nodes import DocumentNode, TopicNode

    def language(name):
        found = getlang_by_name(name)
        if not found:
            sys.exit(f"Kolibri doesn't have a language called \"{name}\". Correct it in manifest.json and try again.")
        return found.code

    class Library(SushiChef):
        channel_info = {
            "CHANNEL_TITLE": channel["title"], "CHANNEL_SOURCE_DOMAIN": channel["domain"], "CHANNEL_SOURCE_ID": channel["id"],
            "CHANNEL_LANGUAGE": "en", "CHANNEL_DESCRIPTION": "Free lessons, stories and labs made by student volunteers and reviewed by Omelora.",
        }

        def construct_channel(self, **kwargs):
            tree = self.get_channel(**kwargs)
            for name in sorted({r["topic"] for r in resources}):
                topic = TopicNode(title=name, source_id=f"topic-{name.lower().replace(' ', '-')}")
                tree.add_child(topic)
                for r in sorted((r for r in resources if r["topic"] == name), key=lambda r: r["title"]):
                    about = {"license": get_license(LICENSES[r["license"]], copyright_holder=r["credit"]), "language": language(r["language"]), "author": r["credit"]}
                    words = " ".join(filter(None, [r["description"], f"Level: {r['level']}." if r["level"] else "", r["attribution"]]))[:400]
                    topic.add_child(DocumentNode(title=r["title"][:200], description=words, source_id=r["id"], files=[DocumentFile(r["files"]["student"])], **about))
                    if "teacher" in r["files"]:
                        # Only coaches can see this one, because it has the answers.
                        topic.add_child(DocumentNode(title=f"{r['title'][:180]} (teacher copy)", description="Answers and notes for teachers.", source_id=f"{r['id']}-teacher", role=roles.COACH, files=[DocumentFile(r["files"]["teacher"])], **about))
            return tree

    return Library()


if __name__ == "__main__":
    check = sys.argv[1:2] == ["--check"]
    paths = sys.argv[2:] if check else [p for p in os.environ.get("OMELORA_PACKAGE", "").split(":") if p]
    if not paths:
        sys.exit(__doc__)
    found_channel, found = read_packages(paths)
    print(f"{len(found)} resources are ready for {found_channel['title']}.")
    if not check:
        make_chef(found_channel, found).main()
