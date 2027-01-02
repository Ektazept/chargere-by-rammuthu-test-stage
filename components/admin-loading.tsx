export function AdminLoading({
  title,
  editor,
}: {
  title: string;
  editor: boolean;
}) {
  return (
    <div className="admin-loading" role="status">
      <span className="sr-only">Loading {title}</span>
      <div aria-hidden="true">
        <div className="load-tools">
          <i />
          <i />
        </div>
        <div className={editor ? "load-editor" : "load-list"}>
          {Array.from({ length: editor ? 6 : 5 }, (_, i) => (
            <div key={i}>
              <i />
              <i />
              <i />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
