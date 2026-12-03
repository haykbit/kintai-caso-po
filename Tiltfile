local_resource(
    'explorador-monitorizacion',
    cmd='npm --prefix frontend ci',
    serve_cmd='npm --prefix frontend run dev',
    deps=['frontend/package.json', 'frontend/package-lock.json', 'frontend/src', 'datos', 'resultados'],
    allow_parallel=True,
    links=['http://127.0.0.1:5174'],
)
