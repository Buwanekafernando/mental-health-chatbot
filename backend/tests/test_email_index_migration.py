from scripts.email_index import ensure_unique_email_index


class FakeUsers:
    def __init__(self, result):
        self.result = result
        self.created = []

    def aggregate(self, pipeline):
        self.pipeline = pipeline
        return self.result

    def create_index(self, *args, **kwargs):
        self.created.append((args, kwargs))


def test_duplicate_email_preflight_never_creates_index(capsys):
    users = FakeUsers([{"duplicate_groups": 1}])
    assert ensure_unique_email_index(users, apply=True) is False
    assert users.created == []
    assert "duplicate normalized email group(s)" in capsys.readouterr().out


def test_clean_preflight_does_not_apply_without_explicit_flag():
    users = FakeUsers([])
    assert ensure_unique_email_index(users) is True
    assert users.created == []


def test_clean_preflight_applies_unique_index_only_when_requested():
    users = FakeUsers([])
    assert ensure_unique_email_index(users, apply=True) is True
    assert users.created == [(("email",), {"unique": True, "name": "uniq_users_email"})]
