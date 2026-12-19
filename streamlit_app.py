from pathlib import Path
import streamlit as st
from streamlit.components.v1 import declare_component

st.set_page_config(page_title='Voxora | Free voice cloning', page_icon='🎙️', layout='wide')
st.markdown('''<style>.block-container{max-width:none;padding:0}header[data-testid="stHeader"]{display:none}</style>''', unsafe_allow_html=True)
app = declare_component('voxora', path=str(Path(__file__).parent / 'studio'))
app(key='local_studio', default=None)
