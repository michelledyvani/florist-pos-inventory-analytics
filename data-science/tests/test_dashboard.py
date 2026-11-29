import pathlib
from streamlit.testing.v1 import AppTest
def test_dashboard_berjalan_tanpa_error():
    at = AppTest.from_file(str(pathlib.Path(__file__).resolve().parents[1] / "dashboard/app.py"), default_timeout=90).run()
    assert not at.exception, at.exception
    assert len(at.tabs) == 6
