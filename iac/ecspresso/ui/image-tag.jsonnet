local env = std.native('env');
local defaultTag = 'latest';

{
  tag: env('IMAGE_TAG', defaultTag),
}
