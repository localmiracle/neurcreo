CREATE FUNCTION studio_cosine(a real[],b real[]) RETURNS double precision LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT CASE WHEN cardinality(a)=cardinality(b) THEN sum(x::double precision*y)/nullif(sqrt(sum(x::double precision*x)*sum(y::double precision*y)),0) END FROM unnest(a,b) v(x,y)
$$;
